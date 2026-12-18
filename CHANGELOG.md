# Changelog

All notable changes are listed here. The project follows [Semantic Versioning](https://semver.org).

## 1.1.1

- Fixed: while a video was uploading to YouTube, every worker on the office screen showed as idle. The upload now shows the publish planner as working, with the upload percentage, and finishes or reports the error on screen.

## 1.1.0 — 2026-12-18

- Agents keep working (and animating) after a failed tool call such as a page that won't open; only a real stop marks them as failed.
- Master prompt button on the office screen, in live mode too: add .md, .txt or .docx prompts, pick one; Claude uses the selected file.
- Wider, responsive side panel.
- Music and sound effects: new sound designer agent; YouTube Audio Library through the browser, your own library or ElevenLabs; music fades and per-scene effects in the edit; `npm run take` copies browser downloads into the channel folder.
- Restore points: the job folder is saved at every stage (deduplicated); go back from the Versions panel or by asking Claude. Restores are undoable.
- YouTube upload with your own Google Cloud OAuth client: `npm run youtube -- connect | status | videos | upload` (video, title, description, tags, thumbnail, captions; private by default).
- Connect existing channel workflow: reads your channel's videos and stats, reviews them and builds the channel files.

## 1.0.0 — 2026-12-18

First public release.

- 3D office screen with six departments and 15 agents, a simple view, day and night, and a sample job that runs without Claude.
- Live mode: Claude Code hooks and the `office` MCP server show agents, stages and approvals on the screen; decisions are made in the browser.
- Workflows: new channel, channel analysis with a master prompt (.md, .txt, .docx), add existing document, new video, new script, video results.
- Video assembly with Remotion: scenes, voice and captions to `output/video.mp4` and `captions.srt`; the finished video and thumbnails play in the approval card.
- Turkish and English: screen, agent notes and reports follow the office language.
- Providers: ai33 or ElevenLabs for voice; Google Flow, Higgsfield or Topview for images and clips; or your own files.
