---
name: open-generative-ai
description: Generate or edit images, videos, audio, music, speech and lip-sync with the Open Generative AI studio models (Nano Banana, Flux, Seedream, Veo, Kling, Seedance, Sora, Hailuo, Wan, Suno-style audio and more) through the open-generative-ai MCP tools. Use when the user asks to make, edit, animate or lip-sync media, e.g. "اعمل صورة", "اعمل فيديو", "generate an image", "make a video from this photo".
---

# Open Generative AI

Tools come from the `open-generative-ai` MCP server of this plugin.

## Workflow
1. Pick a category: `text-to-image`, `image-to-image`, `text-to-video`, `image-to-video`, `video-to-video`, `lip-sync`, `audio`.
2. `list_models` with that category (use `search` to narrow, e.g. "kling", "veo", "nano").
   If the user named no model, choose a sensible default and say which:
   - image: `nano-banana` (fast, good) or a Flux / Seedream model for photoreal
   - video: a Veo, Kling or Seedance model
3. `get_model` to read its inputs (allowed `aspect_ratio`, `duration`, `resolution` values, required fields).
   Inputs without a dedicated argument go in `extra`.
4. Local files: `upload_file` first, then pass the returned URL as `image_url` / `video_url` / `audio_url`.
5. Call the generation tool. Results are saved under `./generated/` and the path is returned (`saved_to`).
   Videos can take minutes: if the tool returns `status: "pending"`, call `get_result` with the `request_id` later.
6. Show the user the saved path and the URL.

Every generation spends Muapi credits; `get_balance` shows what is left. Confirm before large batches.
If a tool says `MUAPI_API_KEY is not set`, tell the user to get a key at https://muapi.ai and run
`export MUAPI_API_KEY=...` before starting Claude Code (or put it in their shell profile).
