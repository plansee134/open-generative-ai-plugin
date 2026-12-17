---
description: Generate a video (text or image to video) with Open Generative AI
argument-hint: <prompt> [image path or URL] [model] [duration]
---
Generate a video with the open-generative-ai MCP tools from this request: $ARGUMENTS

If an image path or URL is given use `image_to_video` (upload local files with `upload_file` first), otherwise `generate_video`. Pick a model with `list_models` if none is named and read its inputs with `get_model`. If the result is pending, poll with `get_result`. Report the saved file path and URL.
