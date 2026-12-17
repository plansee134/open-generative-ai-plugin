#!/usr/bin/env node
// Open Generative AI — MCP server (stdio, no dependencies).
// Wraps the Open-Generative-AI studio API client (vendored from
// https://github.com/Anil-matcha/Open-Generative-AI, MIT) so Claude can
// generate images, videos and audio through api.muapi.ai.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';

const vendor = (p) => new URL(`./vendor/${p}`, import.meta.url).href;
const muapi = await import(vendor('muapi.js'));
const models = await import(vendor('models.js'));

const API = 'https://api.muapi.ai';
const OUTPUT_DIR = process.env.OGA_OUTPUT_DIR || path.join(process.cwd(), 'generated');
const DEFAULT_WAIT = Number(process.env.OGA_WAIT_SECONDS || 240);

function apiKey() {
  const k = process.env.MUAPI_API_KEY || process.env.MUAPI_KEY;
  if (!k) throw new Error('MUAPI_API_KEY is not set. Get a key at https://muapi.ai and export MUAPI_API_KEY before starting Claude Code.');
  return k;
}

const CATEGORIES = {
  'text-to-image': { list: models.t2iModels, run: muapi.generateImage },
  'image-to-image': { list: models.i2iModels, run: muapi.generateI2I },
  'text-to-video': { list: models.t2vModels, run: muapi.generateVideo },
  'image-to-video': { list: models.i2vModels, run: muapi.generateI2V },
  'video-to-video': { list: models.v2vModels, run: muapi.processV2V },
  'lip-sync': { list: models.lipsyncModels, run: muapi.processLipSync },
  'audio': { list: models.audioModels, run: (k, p) => muapi.generateAudio(k, { ...p, _modelId: p.model }) },
};

function summarize(m) {
  const inputs = Object.keys(m.inputs || {});
  return { id: m.id, name: m.name, provider: m.provider_name || m.provider, inputs };
}

async function waitOrPending(promise, getRequestId, waitSeconds) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve({ __pending: true }), waitSeconds * 1000);
  });
  const res = await Promise.race([promise, timeout]);
  clearTimeout(timer);
  if (res && res.__pending) {
    promise.catch(() => {});
    return { status: 'pending', request_id: getRequestId(), note: 'Still running. Call get_result with this request_id later.' };
  }
  return res;
}

async function saveUrl(url, dir = OUTPUT_DIR, name) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed: ${res.status}`);
  fs.mkdirSync(dir, { recursive: true });
  let file = name || path.basename(new URL(url).pathname) || `output-${Date.now()}`;
  const target = path.join(dir, file);
  fs.writeFileSync(target, Buffer.from(await res.arrayBuffer()));
  return target;
}

async function runGeneration(category, args) {
  const cat = CATEGORIES[category];
  const { wait_seconds = DEFAULT_WAIT, download = true, extra = {}, ...rest } = args;
  if (!rest.model) throw new Error('model is required (use list_models).');
  let requestId = null;
  const params = { ...extra, ...rest, onRequestId: (id) => { requestId = id; } };
  const result = await waitOrPending(cat.run(apiKey(), params), () => requestId, wait_seconds);
  if (result?.status === 'pending') return result;
  const out = { status: 'completed', request_id: result.request_id || requestId, url: result.url, outputs: result.outputs };
  if (download && result.url) {
    try { out.saved_to = await saveUrl(result.url); } catch (e) { out.download_error = e.message; }
  }
  return out;
}

const mediaProps = {
  wait_seconds: { type: 'number', description: `Seconds to wait before returning a pending request_id (default ${DEFAULT_WAIT}).` },
  download: { type: 'boolean', description: 'Save the output to the generated/ folder (default true).' },
  extra: { type: 'object', description: 'Any additional model-specific inputs (see get_model).' },
};

const TOOLS = [
  {
    name: 'list_models',
    description: 'List available models in a category. Categories: ' + Object.keys(CATEGORIES).join(', '),
    inputSchema: { type: 'object', properties: {
      category: { type: 'string', enum: Object.keys(CATEGORIES) },
      search: { type: 'string', description: 'Filter by id/name/provider substring.' },
    }, required: ['category'] },
    handler: ({ category, search }) => {
      let list = CATEGORIES[category].list.map(summarize);
      if (search) { const s = search.toLowerCase(); list = list.filter((m) => JSON.stringify([m.id, m.name, m.provider]).toLowerCase().includes(s)); }
      return { count: list.length, models: list };
    },
  },
  {
    name: 'get_model',
    description: 'Show the full input schema of one model (enums, defaults, required fields).',
    inputSchema: { type: 'object', properties: { category: { type: 'string', enum: Object.keys(CATEGORIES) }, id: { type: 'string' } }, required: ['category', 'id'] },
    handler: ({ category, id }) => {
      const m = CATEGORIES[category].list.find((x) => x.id === id);
      if (!m) throw new Error(`Model ${id} not found in ${category}`);
      return m;
    },
  },
  {
    name: 'generate_image',
    description: 'Text-to-image generation.',
    inputSchema: { type: 'object', properties: {
      model: { type: 'string', description: 'e.g. nano-banana, flux-schnell (see list_models text-to-image)' },
      prompt: { type: 'string' }, aspect_ratio: { type: 'string' }, resolution: { type: 'string' }, quality: { type: 'string' }, seed: { type: 'number' }, ...mediaProps,
    }, required: ['model', 'prompt'] },
    handler: (a) => runGeneration('text-to-image', a),
  },
  {
    name: 'edit_image',
    description: 'Image-to-image editing. Pass public image URLs (use upload_file for local files).',
    inputSchema: { type: 'object', properties: {
      model: { type: 'string' }, prompt: { type: 'string' }, image_url: { type: 'string' },
      images_list: { type: 'array', items: { type: 'string' } }, aspect_ratio: { type: 'string' }, resolution: { type: 'string' }, ...mediaProps,
    }, required: ['model'] },
    handler: (a) => runGeneration('image-to-image', a),
  },
  {
    name: 'generate_video',
    description: 'Text-to-video generation.',
    inputSchema: { type: 'object', properties: {
      model: { type: 'string' }, prompt: { type: 'string' }, aspect_ratio: { type: 'string' }, duration: { type: 'number' },
      resolution: { type: 'string' }, generate_audio: { type: 'boolean' }, ...mediaProps,
    }, required: ['model', 'prompt'] },
    handler: (a) => runGeneration('text-to-video', a),
  },
  {
    name: 'image_to_video',
    description: 'Animate an image into a video.',
    inputSchema: { type: 'object', properties: {
      model: { type: 'string' }, prompt: { type: 'string' }, image_url: { type: 'string' },
      images_list: { type: 'array', items: { type: 'string' } }, aspect_ratio: { type: 'string' }, duration: { type: 'number' },
      resolution: { type: 'string' }, generate_audio: { type: 'boolean' }, ...mediaProps,
    }, required: ['model'] },
    handler: (a) => runGeneration('image-to-video', a),
  },
  {
    name: 'video_to_video',
    description: 'Video effects / edits / upscaling on an existing video URL.',
    inputSchema: { type: 'object', properties: { model: { type: 'string' }, video_url: { type: 'string' }, prompt: { type: 'string' }, ...mediaProps }, required: ['model'] },
    handler: (a) => runGeneration('video-to-video', a),
  },
  {
    name: 'lip_sync',
    description: 'Lip-sync a face image or video to an audio URL.',
    inputSchema: { type: 'object', properties: { model: { type: 'string' }, image_url: { type: 'string' }, video_url: { type: 'string' }, audio_url: { type: 'string' }, prompt: { type: 'string' }, ...mediaProps }, required: ['model'] },
    handler: (a) => runGeneration('lip-sync', a),
  },
  {
    name: 'generate_audio',
    description: 'Music / speech / sound generation. Model inputs vary: use get_model and pass them in extra.',
    inputSchema: { type: 'object', properties: { model: { type: 'string' }, prompt: { type: 'string' }, ...mediaProps }, required: ['model'] },
    handler: (a) => runGeneration('audio', a),
  },
  {
    name: 'upload_file',
    description: 'Upload a local file to Muapi and get a public URL for use as image_url/video_url/audio_url.',
    inputSchema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
    handler: async ({ path: p }) => {
      const buf = fs.readFileSync(p);
      const form = new FormData();
      form.append('file', new Blob([buf]), path.basename(p));
      const res = await fetch(`${API}/api/v1/upload_file`, { method: 'POST', headers: { 'x-api-key': apiKey() }, body: form });
      const text = await res.text();
      if (!res.ok) throw new Error(`Upload failed: ${res.status} ${text.slice(0, 200)}`);
      const data = JSON.parse(text);
      return { url: data.url || data.file_url || data.data?.url };
    },
  },
  {
    name: 'get_result',
    description: 'Check / fetch the result of a pending generation by request_id.',
    inputSchema: { type: 'object', properties: { request_id: { type: 'string' }, download: { type: 'boolean' } }, required: ['request_id'] },
    handler: async ({ request_id, download = true }) => {
      const res = await fetch(`${API}/api/v1/predictions/${request_id}/result`, { headers: { 'x-api-key': apiKey() } });
      const data = await res.json();
      const url = data.outputs?.[0] || data.url || data.output?.url;
      const out = { status: data.status, request_id, url, outputs: data.outputs, error: data.error };
      if (download && url && ['completed', 'succeeded', 'success'].includes(data.status)) {
        try { out.saved_to = await saveUrl(url); } catch (e) { out.download_error = e.message; }
      }
      return out;
    },
  },
  {
    name: 'get_balance',
    description: 'Show the Muapi account credit balance.',
    inputSchema: { type: 'object', properties: {} },
    handler: () => muapi.getUserBalance(apiKey()),
  },
  {
    name: 'get_history',
    description: 'List recent generations on the Muapi account.',
    inputSchema: { type: 'object', properties: { limit: { type: 'number' }, cursor: { type: 'string' } } },
    handler: (a) => muapi.getHistory(apiKey(), a),
  },
];

// ---- minimal MCP stdio JSON-RPC ----
const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\n');
const rl = readline.createInterface({ input: process.stdin });
rl.on('line', async (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  const { id, method, params } = msg;
  const reply = (result) => id !== undefined && send({ jsonrpc: '2.0', id, result });
  const fail = (code, message) => id !== undefined && send({ jsonrpc: '2.0', id, error: { code, message } });
  try {
    if (method === 'initialize') {
      return reply({
        protocolVersion: params?.protocolVersion || '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'open-generative-ai', version: '1.0.0' },
      });
    }
    if (method === 'ping') return reply({});
    if (method === 'tools/list') return reply({ tools: TOOLS.map(({ handler, ...t }) => t) });
    if (method === 'tools/call') {
      const tool = TOOLS.find((t) => t.name === params.name);
      if (!tool) return fail(-32602, `Unknown tool ${params.name}`);
      try {
        const out = await tool.handler(params.arguments || {});
        return reply({ content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] });
      } catch (e) {
        return reply({ isError: true, content: [{ type: 'text', text: String(e?.message || e) }] });
      }
    }
    if (method?.startsWith('notifications/')) return;
    return fail(-32601, `Method not found: ${method}`);
  } catch (e) {
    return fail(-32603, String(e?.message || e));
  }
});
