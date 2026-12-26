# Framecrew

**English** · [Türkçe](README.tr.md)

An AI agent office that sets up and runs a YouTube channel for you, new or existing. Nineteen Claude agents work in seven departments like a small media company; you watch them in a 3D office and make the decisions.

**Website and live demo:** [framecrew.flagraph.com](https://framecrew.flagraph.com)

![Framecrew in English](docs/screenshot-en.jpg)

- **Runs on your own Claude plan.** No API key and no extra subscription for the office itself. Everything runs on your computer in Claude Desktop's Code tab (or Claude Code).
- **You approve every step that matters.** Ideas, scripts, the finished video and anything that spends credits come to the Founder's Room on the office screen.
- **Bring your own tools.** Voice with ai33 or ElevenLabs, images with Canva, images and clips with Google Flow, Higgsfield or Topview, or drop in your own files.
- **Restore points at every stage.** If a stage goes wrong, take the job back to where it started, from the screen or the chat.
- **Music, effects and upload.** Background music and sound effects from YouTube's Audio Library, your own files or ElevenLabs; optional automatic upload to your channel with your own Google connection.
- **Turkish and English.** The screen, the agents' notes and the reports follow the office language; each channel has its own video language.

## What it does

| Type in the chat | What happens |
| --- | --- |
| `New channel` | Niche proposals, channel name, brand file, voice and the first 10 video ideas |
| `Connect existing channel` | Reviews a channel you already have and builds its profile, style and plan from its videos |
| `Channel analysis` | Market and competitor analysis, optionally following your own master prompt file (.md, .txt, .docx) |
| `Add existing document` | Splits an analysis or plan you already have into the channel files |
| `Set up Instagram` | Profile, themes, look, rhythm and the first post ideas for a channel or a profile of its own |
| `Connect Instagram` | Lets the office post to that account by itself, at the time you approved |
| `Instagram from video` | A carousel, Reels and stories out of a finished video |
| `New post: <topic>` | A carousel, single picture or story, researched, written and drawn, ready to post |
| `New video` | Idea → research → script → fact check → visuals → voice → music and effects → edit (Remotion) → thumbnail → quality check → upload package → upload |
| `New script: <topic>` | Research and a sourced script only |
| `Video results` | Lessons from your YouTube Studio exports and comments |
| `Office settings` | Change the language and providers |
| `Connect YouTube` | Connects your channel for automatic upload and your own video stats |
| `Go back` | Takes the job back to an earlier stage |
| `Channel plan` | Shows the publishing calendar and fills the free slots with ideas |
| `New short: <topic>` | A vertical video for YouTube Shorts, Reels or TikTok |
| `Shorts from video` | Picks 2-5 moments from a finished long video and makes Shorts from them |
| `Update office` | After `git pull`: copies the changed agents and settings |

Turkish commands work too (`Yeni kanal kur`, `Yeni video`…). The office prepares the video, thumbnail, captions and texts; at the end you choose to upload it yourself or let the office upload it (private by default).

Your **master prompt** goes in with the Master prompt button at the top of the office screen (.md, .txt or .docx). Channel analysis and new channel setup follow the one you select.

## Requirements

- Windows, macOS or Linux
- [Node.js](https://nodejs.org) 22 or newer
- [Claude Desktop](https://claude.ai/download) with a paid Claude plan (Pro or higher). On Windows the Code tab may need [Git for Windows](https://git-scm.com/downloads/win).
- Optional, for production: an account with one voice provider and one image provider (see [Providers](#providers)). Without them the agents prepare prompts and you add the files yourself.

## Install

```bash
git clone https://github.com/celikkalper/framecrew.git
cd framecrew
npm run office        # installs packages the first time, then opens the office in your browser
```

On Windows you can double-click `start-office.cmd` instead.

Then in Claude Desktop:

1. Open the **Code** tab and choose the `framecrew` folder.
2. Type `Set up office` (or `Ofisi kur`). Claude copies the agents and settings and asks for your language and providers. Allow the file changes.
3. Close that chat and open a new one in the same folder. Allow the `office` MCP server if asked.
4. Type `New channel` or `New video`.

The first video edit downloads a browser for Remotion once, so it takes longer.

## Every day

- Open the office: `npm run office` (or `start-office.cmd`, or ask Claude to "open office").
- **Channels and jobs:** the screen has a tab for every channel in the folder. Give each chat one job; jobs on different channels run side by side, each with its own approvals. Two jobs on one channel share its plan files, so the agents take care there; two on the same video are stopped with a question. Renders wait for each other.
- **An office per AI tool:** you can keep one folder for Claude and another for Antigravity. Each office shows its tool next to the name and opens on its own address: if 5173 is taken it picks a free one and prints it.
- **On a small screen** everything is in one column. The office only answers on the computer it runs on, so a phone cannot open it over the network.
- Close it: `npm run office:stop` (or `stop-office.cmd`).
- Give work in the Claude chat; follow progress and approve on the office screen (usually <http://127.0.0.1:5173>; the command prints the address).
- Switch the language with the TR / EN buttons on the screen.

## Updating

The office screen says so when there is a new version. On Windows double-click `update-office.cmd`, or run:

```bash
npm run update
```

It closes the office, applies the new version, installs what is needed and opens the office again. Changes you (or an agent) made in the folder are kept; if the new version changes the same lines, nothing is applied and the files are named. Then say `Update office` in Claude Code and open a new chat; for Gemini CLI, Antigravity and Codex the files are refreshed by the update itself, only open a new chat.

Coming from a version before 1.13.0 (it has no `npm run update` yet)? Once: `npm run office:stop`, `git stash`, `git pull --no-edit`, `git stash pop`, `npm run setup`, and for the other tools `npm run setup:gemini` / `setup:antigravity` / `setup:codex`. (`git stash` and `git stash pop` only matter if you changed files.)

## Providers

Pick them during setup or later with `Office settings`. They are saved in `workspace/office.config.json`.

| Provider | Used for | How to connect |
| --- | --- | --- |
| [ai33](https://ai33.pro) | Voice | The ai33 plugin or MCP server with your ai33.pro account |
| [ElevenLabs](https://elevenlabs.io) | Voice | Claude Desktop → Settings → Connectors → ElevenLabs, or a custom connector to `https://api.elevenlabs.io/v1/mcp` |
| Google Flow | Images, clips | A local Flow MCP server |
| [Higgsfield](https://higgsfield.ai/mcp) | Images, clips | Custom connector to `https://mcp.higgsfield.ai/mcp` |
| Canva (Claude Connectors) | Images, thumbnails, title cards | Settings → Connectors → Canva |
| [Topview](https://topview.ai/mcp) | Images, clips | Custom connector to `https://mcp.topview.ai/mcp` |
| YouTube Audio Library | Music, effects | Claude in Chrome signed in to your YouTube account |
| Own library | Music, effects | Put files in `workspace/library/music/` and `workspace/library/sfx/` |
| Manual | Anything | Put your own files in the video's `audio/`, `assets/` and `sound/` folders |

Each provider uses your own account and credits. The office always shows an estimate and asks before spending them.

### Using Canva for pictures

1. In Claude Desktop open Settings → Connectors → Canva and sign in.
2. Say `Office settings` and choose `canva` as the image provider (or set `"images": "canva"` in `workspace/office.config.json`).
3. Start a video as usual. On the production approval card the office shows how many pictures it will make; after you approve, the visual director makes each scene picture with Canva's image generator (16:9 for videos, 9:16 for Shorts) and saves it in the video's `assets/` folder. The cover designer can also build editable thumbnails and title cards in Canva.

Pictures are generated without text in them; titles and captions are added by the render. After a change of provider, open a new chat so the tools are loaded.

## YouTube upload (optional)

Step-by-step setup (English and Turkish): [docs/youtube-setup.md](docs/youtube-setup.md). Publish times: `npm run schedule -- config "<channel folder>" --days tue,fri --time 18:00 --tz Europe/Istanbul`; each new video then gets the next free slot and goes public by itself. Say "Channel plan" / "Kanal planı" to see and fill the calendar.

The office uploads with YouTube's official Data API through your own Google Cloud project, so no third-party service sees your account:

1. Create a project at [Google Cloud Console](https://console.cloud.google.com), enable **YouTube Data API v3**, set up the OAuth consent screen as External and add yourself as a test user.
2. Create an **OAuth client ID** of type **Desktop app** and save its JSON file as `~/.channel-office/google-client.json` (on Windows `C:\Users\<you>\.channel-office\google-client.json`).
3. Run `npm run youtube -- connect "workspace/channels/<channel>"` (or tell Claude `Connect YouTube`) and, in the browser, choose **that channel's own Google account** and allow access. Add every Google account you will connect as a test user in step 1.

Every channel has its own connection, so you can run channels on different accounts and connecting a new one never replaces another. `npm run youtube -- status` lists them; uploads, `brand` and `videos` always use the connection of the channel folder they are given and stop if that account no longer has the channel.

Uploads start as **private** unless you choose otherwise, with title, description, tags, thumbnail and captions. Google may keep uploads from unverified projects private; you can make them public in YouTube Studio. The tokens stay in `~/.channel-office/tokens/`, outside the project.

## Instagram posting (optional)

Step-by-step setup (English and Turkish): [docs/instagram-setup.md](docs/instagram-setup.md). With your own free Meta app the office posts Reels, carousels, pictures and stories through Meta's official interface, each one only after you approved it. Say `Connect Instagram`; the access token is pasted on a page on your own computer and stays in `~/.channel-office/instagram/`. Meta's interface cannot schedule, so the computer and the office must be on at the time of a post. Without a connection you post by hand and the calendar reminds you.

## Every video is its own

The scriptwriter plans each video (`treatment.md`: hook type, structure, pacing, angle) so that it differs from the channel's last videos, and the quality checker says FIX on repetition. The render also gives each video its own look: scene motion, transitions, caption style and colour grade are picked from the video's folder name unless `scenes.json` sets them, and written to `output/treatment.json`.

## Short videos, speed, memory

- **Shorts, Reels, TikTok:** say "Yeni kısa video: <topic>" or "Videodan kısalar". Vertical videos get big word-by-word captions and separate texts for each platform. They lie in the folder of the long video they come from: `videos/<video>/shorts/`, `instagram/` and `tiktok/`; a Short of its own goes to `videos/shorts/`. List the platforms in the channel's `profile.md`.
- **What is happening now:** the bar above the stages names the agent at work and its task, the render, or the card that waits for you, with the time left. Pictures and recordings are counted as they arrive; for other work the estimate comes from how long it took before in this office (`workspace/.office/durations.json`), so it gets better with every video.
- **Render progress:** while a video renders, a bar on the office screen shows the percentage and the estimated time left (draft and final renders; a failed render is shown too). The estimate appears after a few seconds, once there is enough progress to measure. The same lines are printed in the terminal if you run `npm run render` yourself.
- **Faster renders:** `npm run render -- <video folder> --draft` (half size, for checking); the edit template is built once and reused. By default a render uses half of the processor at low priority, so you can keep working; `"render": { "cores": 8, "priority": "normal", "gpu": true }` in `workspace/office.config.json` makes it faster. With `gpu` the graphics card draws and encodes; if it fails, the render falls back to the processor by itself.
- **Timings:** at the end of every job the office says which stages and agents took longest (`timings.json`).
- **Calendar:** the first tab on the office screen shows the publish dates of all channels, free publish days and what needs a look. Write `Fill the calendar` once to bring in the dates from your plans; `Refresh from YouTube` reads the real state of uploaded videos and changes nothing there.
- **Phone notifications:** "Turn on notifications" in the calendar; the phone reminds you before every publish time and tells you when a card waits for you. It needs only the free ntfy app and a code, no account.
- **Memory:** each channel's `memory.md` holds your standing decisions and is read at the start of every job.
- **Obsidian (optional):** set `"obsidian": { "vault": "<your vault>" }` in `workspace/office.config.json` (or say "Ofis ayarları"), and the open office keeps the notes in your vault both ways, every two minutes. `npm run notes -- sync` does it at once; `"autoSync": false` next to `vault` turns the automatic sync off. A note deleted on one side stays on the other. Two offices need two names: `"folder": "Framecrew-Claude"`.

## Gemini CLI and Antigravity

The office also runs in Google's agent tools, next to Claude Code (the Claude setup is not touched):

```bash
npm run setup:gemini        # Gemini CLI
npm run setup:antigravity   # Antigravity (app, IDE and CLI)
```

They write `GEMINI.md` (it tells the tool to follow `CLAUDE.md`, with the differences), the 19 agents (`.gemini/agents/` or `.agents/agents/`), the `office` MCP server and the hooks that show agents on the office screen. Run them again after updating. Then open the folder in that tool: in Gemini CLI check `/mcp` and `/agents`; in Antigravity trust the folder and check Customizations. The agent settings on the office screen (open an agent) then list that tool's own models: Gemini Flash, Gemini Pro or the session's model in Gemini CLI, and a fast or strong tier in Antigravity (its subagents take tiers, not names like Neon), instead of Haiku / Sonnet / Opus. The setup saves the tool as `platform` in `workspace/office.config.json` (`claude`, `gemini` or `antigravity`); your choice is written into the agent's file. Providers (ai33, Flow, ElevenLabs...) must be added to that tool's MCP settings too. The tool uses your Google account's quota, not Claude's. In Antigravity, agents run in the background; the main agent reports their end to the screen with `office_agent_status`.

## Codex (ChatGPT) — experimental, NOT TESTED

> **Not tested yet.** This setup was written from OpenAI's Codex documentation and has not been run in Codex. Expect rough edges and tell us what breaks.

```bash
npm run setup:codex   # Codex (ChatGPT app, CLI, IDE)
```

It writes `AGENTS.md` (the tool follows `CLAUDE.md` and starts each agent by name; Codex only starts subagents when asked), the 19 agents as `.codex/agents/*.toml`, and `.codex/config.toml` with the `office` MCP server and hooks. Your own text in `AGENTS.md` and your own settings in `config.toml` are kept; only the marked block is rewritten. Then open the folder in Codex and trust the project. Codex asks you to review hooks before they run (`/hooks`); until you do, the office screen will not show agents moving, but the work itself still runs. Add providers (ai33, Flow...) to Codex's MCP settings too. It uses your ChatGPT plan's quota. In the agent settings, "fast" and "strong" use the names in `codexModels` in `workspace/office.config.json` (default `gpt-5.4-mini` and `gpt-5.5`); change them if your Codex uses other model names.

## Choose the colours

Open [Color Hunt](https://colorhunt.co), click a palette you like, copy the link from the address bar and paste it: `Palette: https://colorhunt.co/palette/222831393e46ffd369eeeeee`. Colours work too (`Palette: #222831 #393e46 #ffd369 #eeeeee`). The office asks whether it is for the whole channel or only this video, says which colour is used for what, and pictures, drawn clips, thumbnails, logo and banner follow it. You can also paste the link into the note of an approval card.

## Study a video you like

Say `Study video: <link or file>` (or "make a video like this: <link>"). The office measures the edit: cuts per minute, how the first 30 seconds differ from the rest, shot lengths, main colours, loudness, words per minute, with pictures of the opening and of the whole video. Then it proposes what to take over: the rhythm and the structure, never the pictures, the sound or the sentences.

```bash
npm run reference -- setup                                  # once: gets yt-dlp into workspace/tools/
npm run reference -- study "<link or file>" "workspace/channels/<channel>"
```

A downloaded video is deleted after measuring (`--keep` leaves it). YouTube's terms do not allow downloading without permission; whether to use links is your decision, a file you already have works the same way. Only public videos, no sign-in.

## Quality checks

Every picture and clip is used once in a video, and clips are never looped or reversed: the final render stops if it finds that. A long scene takes several `shots`. Long videos get an end screen of 12 seconds (`"endScreen": { "text": "...", "seconds": 12 }` or `false` in `scenes.json`); the video and subscribe elements on it are placed in YouTube Studio.

Every render measures itself and writes `output/check/` in the video folder: a report (black picture, stretches where nothing changes, flashes, silence, loudness, repeated, looped or reversed pictures, scenes of equal length) and pictures of every scene and of the opening. The quality checker reads it and looks at the pictures. The sound is brought to -14 LUFS (`"render": { "loudness": -16 }` in `workspace/office.config.json` changes it, `false` turns it off).

```bash
npm run check -- "<video folder>"   # measure a finished video again
npm run videos -- list             # every video by kind (tidy: move Shorts into their long video's folder)
npm run words -- "<video folder>"   # check the script before recording
npm run visuals -- "<video folder>" # check pictures and clips before rendering
```

The words check finds places without a source, sentences copied from the channel's other videos, figures that are not in `research.md` and worn-out phrases. In `New video` and `New script` both run by themselves. Neither can judge pronunciation, tone or whether a joke works: you still watch the video before approving it. Parts adapted from [Vidbucks](https://github.com/eynalliomer/vidbucks) (MIT).

## Template packs (optional)

Title cards, counters, charts, lower thirds and transitions you can drop into a scene. All are MIT licensed and are downloaded to your computer, not shipped in this repository.

```bash
npm run packs -- add rendercomp      # RenderComp Free, 50 templates
npm run packs -- add rve             # React Video Editor Templates, 81
npm run packs -- add remocn          # Remocn, 700+ components
npm run packs -- find chapter        # search the indexes
npm run packs -- use rendercomp/chapter-title --install
```

In `scenes.json`: `"template": { "id": "rendercomp/chapter-title", "props": { "title": "..." }, "mode": "replace" }` (`overlay` draws on top of the picture). The editor agent does this for you when a scene needs one. The optional [remotion-superpowers](https://github.com/DojoCodingLabs/remotion-superpowers) plugin adds more Remotion skills: `/plugin marketplace add DojoCodingLabs/remotion-superpowers`, `/plugin install remotion-superpowers@remotion-superpowers`, then `/setup`.

### Explainer Video styles (optional)

The office knows 214 code-drawn styles: 132 ready templates and 82 guides. [Explainer Video](https://doorlessai.github.io/explainer-video/) (MIT) has the 132 3D and animation styles: product launches, countdowns, how-it-works cutaways, maps and charts, essays. They become silent clips that a scene uses as its picture, at no image credits. Needs Node, Chromium and FFmpeg; rendering takes a while on slow computers.

```bash
npm run explainer -- add                  # download and install
npm run explainer -- list map             # find a style
npm run explainer -- info <style>         # what it looks like
npm run explainer -- sample <style> out.mp4
```

**Reading time:** `npm run explainer -- check` says when writing in a clip is gone before it can be read; the render's report checks it again against the real length of the scene. The rules for motion, charts and numbers are in `setup/guides/motion.md`.

**Own 3D scenes:** the visual director can also draw a Three.js scene without a style, when a sentence is about a thing with depth (a machine, a building, a cutaway). `npm run explainer -- start three <project folder>` writes the first page, `npm run explainer -- still <project folder> out.png --at 2` shows one frame. A person, a car, a plane, a robot and a cat are ready made and take the video's own colours (`npm run explainer -- model`). It is part of "use Explainer clips"; there is nothing to install. If you have Blender 4.2 or newer and want it for a scene, say so ("make scene 3 in Blender"); it is never used otherwise.

**Guide styles** (marked `[guide]` in the list) such as neon tubes, ukiyo-e, thermal camera, stained glass or pixel RPG have no demo film. They describe the look (colours, fonts, signature, rules) and the visual director draws the clip from scratch, so they take longer than a ready template. `npm run explainer -- start neon-tubes <project folder>` writes the first page. Adapted from Vidbucks and Lemo-Opuscar (MIT).

**How it is used:** `npm run setup` installs the engine with the office, so there is nothing else to enable. In `New video`, the production approval card asks once per video: **Use Explainer clips (free)** or **Pictures only**, and says which scenes it thinks suit them (diagrams, maps, cutaways, countdowns, number reveals). To stop the question for a channel, add a line to that channel's `memory.md`, for example `2026-12-22: always use Explainer clips` or `never use Explainer clips`. If the engine is missing, run `npm run explainer -- add` once.

The visual director writes a small project for each video, checks it and builds the clip (`check`, `build`). Styles are inspired by real channels; the office never uses their names, logos or characters.

## Restore points

Whenever a stage starts, the office saves the job folder (only changed files take extra space). Open **Versions** on the job bar, or tell Claude `Go back`, to return to the start of any stage. The current state is saved first, so going back can be undone too. Rendered videos and files over 200 MB are not copied (render again after going back), and points older than 30 days are removed, except the newest of each folder.

## How it works

```
Claude Desktop (your account)
 ├─ main chat: runs the workflow from CLAUDE.md
 ├─ 19 subagents (.claude/agents)          ──hooks──▶  office server (127.0.0.1:5174)  ──WebSocket──▶  office screen (127.0.0.1:5173)
 └─ office MCP server (approvals, stages)  ──HTTP───▶        ▲ decisions from the screen ───────────────────┘
```

- `apps/web`: the office screen (React, Tailwind CSS, shadcn/ui, three.js). Without the server it runs a sample job so you can try it.
- `apps/server`: the local office server, Claude Code hook receiver, the `office` MCP bridge, restore points, master prompts and the YouTube client.
- `apps/render/post.mjs`: draws Instagram posts from `post.json` (`npm run post`), with real type and no credits.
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

- Framecrew is an independent open-source project. It is not affiliated with or endorsed by Anthropic, YouTube/Google, ElevenLabs, Higgsfield, Topview or ai33.
- Agents use your Claude plan's usage limits. Long video jobs can use a good share of them.
- You are responsible for what you publish. Follow YouTube's policies, including the altered or synthetic content disclosure.

## License

[MIT](LICENSE)
