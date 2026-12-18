# Channel Office

**English** · [Türkçe](README.tr.md)

An AI agent office that sets up and runs a YouTube channel for you, even if you have no channel yet. Fifteen Claude agents work in six departments like a small media company; you watch them in a 3D office and make the decisions.

![Channel Office in English](docs/screenshot-en.jpg)

- **Runs on your own Claude plan.** No API key and no extra subscription for the office itself. Everything runs on your computer in Claude Desktop's Code tab (or Claude Code).
- **You approve every step that matters.** Ideas, scripts, the finished video and anything that spends credits come to the Founder's Room on the office screen.
- **Bring your own tools.** Voice with ai33 or ElevenLabs, images and clips with Google Flow, Higgsfield or Topview, or drop in your own files.
- **Turkish and English.** The screen, the agents' notes and the reports follow the office language; each channel has its own video language.

## What it does

| Type in the chat | What happens |
| --- | --- |
| `New channel` | Niche proposals, channel name, brand file, voice and the first 10 video ideas |
| `Channel analysis` | Market and competitor analysis, optionally following your own master prompt file (.md, .txt, .docx) |
| `Add existing document` | Splits an analysis or plan you already have into the channel files |
| `New video` | Idea → research → script → fact check → visuals → voice → edit (Remotion) → thumbnail → quality check → upload package |
| `New script: <topic>` | Research and a sourced script only |
| `Video results` | Lessons from your YouTube Studio exports and comments |
| `Office settings` | Change the language and providers |

Turkish commands work too (`Yeni kanal kur`, `Yeni video`…). You upload to YouTube yourself; the office prepares the video, thumbnail, captions and texts.

## Requirements

- Windows, macOS or Linux
- [Node.js](https://nodejs.org) 22 or newer
- [Claude Desktop](https://claude.ai/download) with a paid Claude plan (Pro or higher). On Windows the Code tab may need [Git for Windows](https://git-scm.com/downloads/win).
- Optional, for production: an account with one voice provider and one image provider (see [Providers](#providers)). Without them the agents prepare prompts and you add the files yourself.

## Install

```bash
git clone https://github.com/celikkalper/channel-office.git
cd channel-office
npm run office        # installs packages the first time, then opens the office in your browser
```

On Windows you can double-click `start-office.cmd` instead.

Then in Claude Desktop:

1. Open the **Code** tab and choose the `channel-office` folder.
2. Type `Set up office` (or `Ofisi kur`). Claude copies the agents and settings and asks for your language and providers. Allow the file changes.
3. Close that chat and open a new one in the same folder. Allow the `office` MCP server if asked.
4. Type `New channel` or `New video`.

The first video edit downloads a browser for Remotion once, so it takes longer.

## Every day

- Open the office: `npm run office` (or `start-office.cmd`, or ask Claude to "open office").
- Close it: `npm run office:stop` (or `stop-office.cmd`).
- Give work in the Claude chat; follow progress and approve on the office screen at <http://127.0.0.1:5173>.
- Switch the language with the TR / EN buttons on the screen.

## Providers

Pick them during setup or later with `Office settings`. They are saved in `workspace/office.config.json`.

| Provider | Used for | How to connect |
| --- | --- | --- |
| [ai33](https://ai33.pro) | Voice | The ai33 plugin or MCP server with your ai33.pro account |
| [ElevenLabs](https://elevenlabs.io) | Voice | Claude Desktop → Settings → Connectors → ElevenLabs, or a custom connector to `https://api.elevenlabs.io/v1/mcp` |
| Google Flow | Images, clips | A local Flow MCP server |
| [Higgsfield](https://higgsfield.ai/mcp) | Images, clips | Custom connector to `https://mcp.higgsfield.ai/mcp` |
| [Topview](https://topview.ai/mcp) | Images, clips | Custom connector to `https://mcp.topview.ai/mcp` |
| Manual | Anything | Put your own files in the video's `audio/` and `assets/` folders |

Each provider uses your own account and credits. The office always shows an estimate and asks before spending them.

## How it works

```
Claude Desktop (your account)
 ├─ main chat: runs the workflow from CLAUDE.md
 ├─ 15 subagents (.claude/agents)          ──hooks──▶  office server (127.0.0.1:5174)  ──WebSocket──▶  office screen (127.0.0.1:5173)
 └─ office MCP server (approvals, stages)  ──HTTP───▶        ▲ decisions from the screen ───────────────────┘
```

- `apps/web`: the office screen (React, three.js). Without the server it runs a sample job so you can try it.
- `apps/server`: the local office server, Claude Code hook receiver and the `office` MCP bridge.
- `apps/render`: the Remotion template that joins scenes, voice and captions into `output/video.mp4` and `captions.srt`.
- `setup/claude`: the agents, permissions and hooks that `Set up office` copies into `.claude/`.
- `workspace/channels/<channel>`: your channels. This folder is never committed.

The server only listens on `127.0.0.1` and refuses requests from other sites. Media is served only from the channels folder.

## Development

```bash
npm run setup     # install all packages
npm run dev       # server + screen with live reload
npm test          # web and server tests
npm run build     # build the screen
```

Code identifiers are English; screen text lives in `apps/web/src/i18n/strings.ts`. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Notes

- Channel Office is an independent open-source project. It is not affiliated with or endorsed by Anthropic, YouTube/Google, ElevenLabs, Higgsfield, Topview or ai33.
- Agents use your Claude plan's usage limits. Long video jobs can use a good share of them.
- You are responsible for what you publish. Follow YouTube's policies, including the altered or synthetic content disclosure.

## License

[MIT](LICENSE)
