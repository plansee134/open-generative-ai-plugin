# Open Generative AI — Claude Code plugin

Turns [Open-Generative-AI](https://github.com/Anil-matcha/Open-Generative-AI) (MIT) into a Claude Code plugin:
an MCP server built on the studio's own API client and model catalog (`server/vendor`, 600+ models), a skill, and slash commands.

## Install
```bash
claude plugin marketplace add plansee134/open-generative-ai-plugin
claude plugin install open-generative-ai@open-generative-ai-marketplace
```
Requirements: Node 18+, and a Muapi API key from https://muapi.ai:
```bash
export MUAPI_API_KEY=your_key
```

## What you get
- MCP tools: `list_models`, `get_model`, `generate_image`, `edit_image`, `generate_video`, `image_to_video`,
  `video_to_video`, `lip_sync`, `generate_audio`, `upload_file`, `get_result`, `get_balance`, `get_history`
- Commands: `/open-generative-ai:image`, `/open-generative-ai:video`, `/open-generative-ai:models`, `/open-generative-ai:studio`
- Skill `open-generative-ai` so Claude uses the tools on requests like "make a video of ...".

Outputs are saved to `./generated/` (override with `OGA_OUTPUT_DIR`).
