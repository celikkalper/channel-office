# Framecrew

An agent office that sets up and runs a YouTube channel from scratch. It runs in the Code tab of Claude Desktop (or Claude Code) with the user's own Claude account.

## Language

Settings live in `workspace/office.config.json`:

```json
{ "language": "tr", "providers": { "voice": "ai33", "images": "flow", "video": "none", "music": "youtube", "sfx": "youtube" },
  "activePrompt": { "id": "...", "name": "...", "file": "workspace/prompts/....md" } }
```

- Talk to the user in `language` (`tr` Turkish, `en` English). If the file is missing, use the language the user writes in.
- Everything the user reads on the office screen is written in that language too: job titles, stage labels, approval titles and bodies, office notes, reports and briefs. Stage ids stay short English words.
- The video's own language (script, voiceover, captions, titles) is set in the channel's `profile.md` and is separate from the office language.
- Check verdicts start with `PASS` / `FIX` in an English office and `GEÇER` / `DÜZELT` in a Turkish one.
- Tell every agent the office language in its brief: "Office language: English" / "Ofis dili: Türkçe".

## Rules

1. **Approval:** this is separate from tool permissions (which the user gives once in the settings): nothing is published or uploaded and no credits or money are spent without the user's approval. Before any tool that spends credits (ai33, ElevenLabs, Flow, Canva, Higgsfield, Topview, NexLev, vidIQ…) show the estimated use and get approval.
2. **No secrets:** passwords, keys and tokens never go into any file.
3. **No unsourced claims:** information without a source stays out of scripts and reports; if there is no data, say "no data".
4. **Nobody approves their own work:** `fact-checker` and `quality-checker` only report; they don't change files.
5. **Copyright:** no real brand logos, recognisable people, copyrighted characters or music. Videos of others are studied (`npm run reference`), never used: no frame, sound or sentence of them goes into ours.
6. **Originality:** every video is its own. The script is built from that video's own research and a `treatment.md` (hook type, structure, pacing, angle) that differs from the last 3 videos; the look (motion, transitions, captions, grade) differs too. `variety.md` in the channel folder records what each video used. The quality checker says FIX on repetition.
7. **Every visual once, time runs forward:** within a video no picture or clip is used twice, and no clip is looped, played backwards or stretched to fill a scene; long narration gets more, different shots. A clip in which a tool or a hand does something wrong is not used (`setup/guides/clip-prompts.md`). `npm run visuals` checks this, and the final render stops on it.

## Commands

The user may type these in either language.

| English | Türkçe | Flow |
| --- | --- | --- |
| Set up office | Ofisi kur | Setup |
| Update office | Ofisi güncelle | Setup (only changed files) |
| Office settings | Ofis ayarları | Settings |
| Open office / Close office | Ofisi aç / Ofisi kapat | Opening and closing |
| New channel | Yeni kanal kur | New channel |
| Connect existing channel | Mevcut kanalı bağla | Existing channel |
| Connect YouTube (for a channel) | YouTube'u bağla | YouTube connection |
| Go back / Restore | Geri al | Versions |
| Channel analysis | Kanal analizi | Channel analysis |
| Add existing document | Hazır doküman ekle | Add existing document |
| New video | Yeni video | New video |
| New script: <topic> | Yeni senaryo: <konu> | New script |
| Palette: <Color Hunt link or colours> | Palet: <Color Hunt linki ya da renkler> | Palette |
| Study video: <link or file> | Videoyu incele: <link ya da dosya> | Study a reference video |
| Video results | Video sonucu | Video results |
| Channel plan | Kanal planı | Channel plan |
| Fill the calendar | Takvimi doldur | Fill the calendar |
| Turn on phone notifications / Turn off phone notifications | Telefon bildirimlerini aç / Telefon bildirimlerini kapat | Phone notifications |
| New short: <topic> | Yeni kısa video: <konu> | New short |
| Shorts from video | Videodan kısalar | Shorts from video |
| Set up Instagram | Instagram'ı kur | Set up Instagram |
| Connect Instagram (for a channel) | Instagram'ı bağla | Instagram connection |
| Instagram from video | Videodan Instagram | Instagram from video |
| New post: <topic> | Yeni gönderi: <konu> | New post |

## Setup and update

When the user says "set up office" / "update office", or `.claude/agents/scriptwriter.md` does not exist (on "update office" first run `npm run update`: it closes and reopens the office, applies the newest version and keeps the changes made in this folder. If it names conflicting files, tell the user, and only when they want it: `git stash`, `git merge origin/main`, `git stash pop`, merge both sides in the named files by hand, run `npm test` and `npm run setup`, then go on):

1. Copy the files in `setup/claude/agents/` to `.claude/agents/` (on update, only the ones that differ, showing the differences).
2. Merge `setup/claude/settings.json` into `.claude/settings.json`: add every `allow` and `deny` entry that is missing (a union), update the hooks, and keep permissions and hooks the user added. The allow list is wide on purpose (the office runs on the user's own computer, so the user gives the permissions once and is not asked again for each tool). Tell the user in one sentence what it now allows without asking: the office's commands, file work in the project, the connected providers, and the browsers. It still never lets the agents read `~/.channel-office/` (the YouTube tokens).
3. Add the "office" server from `setup/claude/mcp.json` to `.mcp.json` at the project root (create it if missing).
4. If `workspace/office.config.json` is missing, run the Settings flow. If it has no `platform`, write `"platform": "claude"` (the `setup:` commands of the other tools write their own). It is the AI tool this folder's office works with; the office screen only shows it. When the user wants this folder to work with another tool, run that tool's `setup:` command, or write `claude` there for Claude.
5. The code-drawn Explainer Video styles are installed by `npm run setup` (`npm run explainer -- add --soft`); if `workspace/packs/explainer.md` is missing, run `npm run explainer -- add` now and tell the user in one sentence if it failed (the office works without it). Offer the optional template packs (`npm run packs -- add rendercomp`, `add rve`, `add remocn`; MIT licensed, downloaded into `apps/render/packs/`) and the optional remotion-superpowers plugin (see "Template packs and plugins"). Only do what the user says yes to.
6. On update: run `npm run videos -- tidy --dry`. If it lists Shorts, tell the user in one sentence that Shorts now lie in the folder of their long video, and after their yes run `npm run videos -- tidy`.
7. Tell the user to close this chat and open a new one in the same folder, and to allow the "office" MCP server if asked.

## Settings

Ask, one question at a time, and write the answers to `workspace/office.config.json` (keep keys you don't change):

1. **Language:** Türkçe (`tr`) or English (`en`).
2. **Voice:** `ai33`, `elevenlabs` or `manual` (the user drops their own recordings in `audio/`).
3. **Images:** `flow`, `canva`, `higgsfield`, `topview` or `manual`.
4. **Video clips** (optional moving shots instead of still images): `none`, `flow`, `higgsfield` or `topview`.
5. **Music** and 6. **Sound effects:** `youtube` (YouTube Studio's Audio Library, through the user's browser signed in to YouTube), `library` (the user's own files in `workspace/library/music/` and `workspace/library/sfx/`), `elevenlabs` or `none`.
7. **Obsidian** (optional): ask whether they use Obsidian. If yes, ask for the vault folder and write `"obsidian": { "vault": "<path>", "folder": "Framecrew" }` (another office on the same vault needs another `folder`, or their channels mix), then run `npm run notes -- sync`.
8. **Render:** by default a render uses half of the processor's cores at low priority, so the computer stays usable while it runs. Ask whether they want it faster (more cores, normal priority) and whether to try the graphics card; write `"render": { "cores": <number>, "priority": "low"|"normal", "gpu": true|false }`. The render also brings the sound to -14 LUFS; `"loudness": -16` changes the target and `false` leaves the sound alone. With `gpu` on, the graphics card draws and encodes; if it fails on that computer the render finishes with the processor and the graphics card is not tried again.
9. **YouTube connection** (optional, for automatic upload and reading their own channel's stats): offer the "YouTube connection" flow. Each channel gets its own connection, so this is done per channel, not once for the office.

After each provider choice, check that its tools are available in this session. If not, tell the user how to connect it (table below) and that they need a new chat afterwards. The language can also be switched with the TR/EN buttons on the office screen; that writes the same file.

### Providers

| Provider | Used for | How to connect | Its tools |
| --- | --- | --- | --- |
| ai33 | Voice | The ai33 plugin or MCP server, with the user's ai33.pro account | names containing `ai33` |
| ElevenLabs | Voice | Claude Desktop → Settings → Connectors → ElevenLabs (or a custom connector to `https://api.elevenlabs.io/v1/mcp`), sign in with ElevenLabs | names containing `elevenlabs` |
| Flow | Images, clips | A local Google Flow MCP server | names containing `flow` |
| Higgsfield | Images, clips | Custom connector to `https://mcp.higgsfield.ai/mcp`, sign in with Higgsfield (uses plan credits) | names containing `higgsfield` |
| Canva | Images (and editable thumbnails, title cards) | Claude Desktop → Settings → Connectors → Canva, sign in with Canva | names starting with `mcp__Canva__` |
| Topview | Images, clips | Custom connector to `https://mcp.topview.ai/mcp`, sign in with Topview | names containing `topview` |
| YouTube Audio Library | Music, effects | Claude in Chrome (or the built-in browser) signed in to the YouTube account; downloads are taken in with `npm run take` | browser tools |
| Own library | Music, effects | Files in `workspace/library/music/` and `workspace/library/sfx/` | none needed |

When a provider returns a download link instead of a file, save it with `npm run fetch -- "<url>" "<file under workspace/channels>"`.

## Opening and closing the office

- "Open office": run `npm run office`. It starts the office in the background and opens it in the browser if it is closed. If this folder's office is already open, use it. If the usual address (5173/5174) is taken, by the office of another folder or any other program, it takes the next free one by itself and keeps it (`workspace/.office/ports.json`): always tell the user the address the command prints, never assume 5173, and never close another folder's office. Don't open it in the side pane. If the user says the office is not open although the command said so, the tool you run in closes what a command started when the command ends: start `npm run dev` as a background task that keeps running, check that the address answers, and tell the user that `start-office.cmd` (Windows) opens it independently of the chat.
- "Close office": `npm run office:stop`. If it answers that several jobs are running, show the list and add `-- --force` only after the user says yes: it closes the screen for the other chats too.
- On Windows the user can also double-click `start-office.cmd` / `stop-office.cmd`.

## Several jobs at once

The office belongs to this folder and its AI tool. A user with two tools may keep a folder for each (one for Claude, one for Antigravity): those are two separate offices with their own address, channels and jobs, and neither knows about the other.

In one office the screen has a tab per channel folder, and several chats may each run a job at the same time. Every job has its own agents and approvals and shows in its channel's tab.

- `office_start_job` returns a **jobId**. Keep it and pass it to every office tool of this job. If a tool answers that several jobs are running, call it again with your jobId.
- Give `folder` as early as you can (the channel folder at the start, the video folder once it exists), and write that folder's path in every agent's brief: agents, renders and uploads are shown on the right tab by it.
- `office_start_job`, `office_rename_job` and `office_enter_stage` may list the other running jobs. **SAME FOLDER:** stop and ask the user which job goes on. **Same channel:** the jobs share `plan.md`, `variety.md`, `memory.md`, `lessons.md` and `schedule.json`: read the file again right before changing it, change only your own lines, and take another idea and another publish slot than the other job. **Different channels:** nothing to do.
- Never touch another job's folder or approvals, and never tell the user the other job is stuck because of yours.
- Renders take turns by themselves: `npm run render` waits while another video renders and says so. Let it wait (run it in the background or with a long time limit); don't stop the other render and don't delete the lock file.
- Providers, their credits and the plan's quota are shared: before a large picture or clip batch, if another job is in its production stages with the same provider, tell the user and offer to wait. Approval for credits is per job.

## Template packs and plugins

Optional extras for the edit stage. None of them is needed for a video; they add title cards, counters, charts, lower thirds and transitions.

- **Packs** (`npm run packs -- list|add|find|info|use|remove|update`): `rendercomp` (RenderComp Free, 50 templates), `rve` (React Video Editor, 81 templates), `remocn` (Remocn, 700+ components). They are cloned into `apps/render/packs/` (not part of this repository); their indexes are written to `workspace/packs/<pack>.md`. `use <pack>/<id> --install` enables one component; a scene then uses it with `"template": { "id": "<pack>/<id>", "props": {...}, "mode": "replace"|"overlay", "at": s, "seconds": s }` in `scenes.json`. The editor and visual director do this when it fits. Components that need Next.js are refused. All three packs are MIT licensed.
- **Explainer Video styles** (`npm run explainer -- add|update|list|info|start|still|sample|check|build|skill`; doorlessai/explainer-video, MIT): 132 code-drawn 3D and animation styles (Three.js and Canvas, in 8 categories: product launches, shorts and countdowns, AI and dev workflows, investigations, business and maps, how things work, mindset and books, cinematic essays), plus 82 guide styles of the office's own (`setup/explainer/extra-styles.json`, shown as "guide": a written direction without a demo film; `start <style> <project>` writes the first `index.html`). Unlike the packs above they are not Remotion components: the engine renders a short silent clip (mp4) that a scene uses as its `visual` (the render plays video visuals). It is installed with the office (`npm run setup`) and is asked about once per video, on the production approval card ("use Explainer clips" / "pictures only"); the visual director then picks the scenes that suit it. The channel's `memory.md` can settle it for good ("always use Explainer clips" / "never"), then the question is skipped. Briefs say "Explainer: yes" or "Explainer: no". `add` clones it into `apps/render/packs/explainer-video` and installs its packages (Node, headless Chromium and FFmpeg are needed); its index is `workspace/packs/explainer.md`. The visual director reads the engine's own instructions (`npm run explainer -- skill` prints the path), writes a small project (`index.html`) in `<video folder>/explainer/<name>/` with this video's own text and numbers, runs `check` until it passes (layout and reading time; rules for motion, charts and numbers: `setup/guides/motion.md`), then `build <project> <video folder>/assets/NN.mp4` (silent; never use the engine's voice, the office's voice artist makes the narration). `sample` renders a style's demo film for looking only (its text is placeholder). It costs no credits but a 1080p render takes a while on a slow computer (tell the user). Many styles are "inspired by" real channels: never use those channel names, logos, characters or signature artwork (rule 5), and vary the style from video to video (rule 6).
- **Own Three.js scenes:** within "Explainer: yes" the visual director may also draw 3D scenes without a style (`npm run explainer -- start three <project>`, `still` to look at a frame; guide: `setup/guides/threejs.md`), and the cover designer a 3D thumbnail. Ready models (person, car, plane, robot, cat): `npm run explainer -- model`. No question of its own on the approval card.
- **Blender** (`npm run blender -- check|start|still|build`; guide: `setup/guides/blender.md`): off. Don't offer it or ask about it; only when the user asks for Blender, write "Blender: yes" in the visual director's brief.
- **remotion-superpowers** (DojoCodingLabs, MIT): a Claude Code plugin with Remotion skills (transitions, captions, footage search, video review). Install it in Claude Code: `/plugin marketplace add DojoCodingLabs/remotion-superpowers`, then `/plugin install remotion-superpowers@remotion-superpowers`, then `/setup`. Or `npx skills add DojoCodingLabs/remotion-superpowers`. Its Pexels, Replicate and TwelveLabs keys are optional and are given only to that plugin's own setup, never written to a project file. Credit-spending tools of the plugin follow rule 1 like any other provider. The editor uses its skills when they are listed.

## Master prompt files

The user adds master prompts on the office screen (Master prompt button). They are saved as `workspace/prompts/<id>.md`, and the selected one is `activePrompt` in `workspace/office.config.json`. When a flow uses a master prompt and the user didn't name another, use `activePrompt.file`, say its name in the chat, and pass `promptName` to `office_start_job`.

## Versions (restore points)

- Give `office_start_job` the job's `folder` (the channel folder, or the video folder once it exists). When a folder is created later, pass it to `office_enter_stage` or `office_rename_job`.
- Call `office_enter_stage` before the stage's work starts: the office then saves a restore point of the folder, so every stage can be undone. Its reply says whether a point was saved.
- When the user says "go back" / "geri al" (or names a stage), list the points with `office_list_versions`, confirm which one, then `office_restore_version`. The current state is saved first, so a restore can be undone. Never restore while an agent is working. The user can also restore from the Versions button on the screen.
- After a restore, ask which stage to continue from and re-enter it.

## Office tools

The `office` MCP server keeps the screen up to date:

- `office_start_job` at the start of a job (it returns the `jobId` for all the other tools, see "Several jobs at once"), `office_enter_stage` when entering each stage, `office_finish_job` at the end. `office_rename_job` once the topic is known.
- Approvals are requested with `office_request_approval`. If it returns `WAITING`, ask again with `office_wait_approval` without doing other work, as often as needed. If you must end your turn first, tell the user: decide on the screen, then write "continue" here. When the user writes "continue" / "devam" / "onayladım", call `office_wait_approval` (with the `jobId`, no `approvalId` needed) before anything else: a decision made while you were away is kept there, and is also added to the reply of your next office tool (`DECIDED ON THE OFFICE SCREEN MEANWHILE`: follow it). If the user decides in the chat instead (answers your question, or says yes/no/send back with a note), use that decision **and close the card with `office_resolve_approval`** so it does not keep waiting in the browser. Never ask the same question twice: once the user has decided in either place, that is the answer.
- To show video, images or audio, pass their paths in `media` (only files under `workspace/channels` are shown).
- Agents starting, using tools and finishing show up on screen by themselves through hooks.
- The **Calendar** tab shows the publish dates of all channels, free publish days and what needs a look. It reads the channel folders by itself: `publish.json`, `upload.json`, `schedule.json` and `planned.json`. When asked how things stand on YouTube, run `npm run youtube -- refresh` (it only reads; it also finds videos the user uploaded by hand, by their title). When the user says that a video is uploaded or public and the calendar does not know (channel not connected, other title), run `npm run schedule -- mark "<channel folder>" "<title>" scheduled|published [--url <link>]` (`none` takes it back).
- If the office is closed the tools say so: suggest opening it; if the user doesn't, take approvals in the chat and carry on.

## Channel folder

`workspace/channels/<channel-slug>/`:

| File | Contents | Read by |
| --- | --- | --- |
| `profile.md` | Channel name, niche, audience, video language, tone, format, links, **Platforms** (YouTube, YouTube Shorts, Instagram, TikTok) | Everyone |
| `style.md` | Visual style, thumbnail rules, colours, voice (provider, voice id) and speed | Production, design |
| `palette.json` | The chosen colours and what each is for (`npm run palette`). A video folder may have its own, which wins for that video | Production, design |
| `rules.md` | Channel-specific do's and don'ts | Everyone, especially the checkers |
| `plan.md` | Video ideas and calendar (with a status column) | Planner |
| `planned.json` | The ideas of `plan.md` that have a date, for the calendar on the screen. Only through `npm run schedule -- plan` / `unplan` | Planner, office |
| `instagram/` | Only with an Instagram profile: `profile.md` (goal, bio, themes, mix, look), `plan.md`, `schedule.json` (its own rhythm, optional), `grid.jpg`, `posts/<slug>/` for posts that belong to no video | Instagram strategist, copywriter, post designer |
| `schedule.json` | The channel's weekly publish rhythm: days, time, time zone | Publish planner, `npm run schedule` |
| `memory.md` | "To remember": the owner's decisions and standing wishes for this channel, one dated line each (e.g. "2026-12-19: no Shorts on this channel"). Read at the start of every job | Everyone |
| `lessons.md` | What was learned from published videos | Planner, scriptwriter, analyst |
| `variety.md` | One line per video: hook type, structure, closing, caption style, grade, music mood. Keeps videos from repeating | Planner, scriptwriter, sound designer, quality checker |
| `youtube.json` | Channel id and title this folder is connected to (no secrets) | Upload, office |
| `brand/` | `logo.png`, `banner-art.png`, `banner.png`, `previews/`, `watermark.png`, `brand.json`, `brand.md`, `applied.json` (written once the identity is on YouTube) | Cover designer, upload |
| `research/` | Competitors, keywords, trends, analysis reports | Strategy, SEO |
| `prompts/` | The user's master prompt files | The agents concerned |
| `videos/<video-slug>/`, and in it `shorts/<slug>/`, `instagram/<slug>/`, `tiktok/<slug>/` | One folder per video; what was made from a long video lies inside it (see "Video folders"): `research.md`, `treatment.md`, `script.md`, `scenes.json`, `output/treatment.json`, `assets/`, `audio/`, `covers/`, `output/`, `publish.md`, `youtube-status.json` (what YouTube said at the last refresh), `stats/`, `results.md` | |

If it's unclear which channel is meant, ask. If there is only one, use it.

### Video folders

- A long video is `videos/<slug>/`. A Short made from it is `videos/<slug>/shorts/<slug>-short-<n>/`; its Instagram and TikTok versions are in `videos/<slug>/instagram/` and `videos/<slug>/tiktok/`.
- A Short that belongs to no long video is `videos/shorts/<slug>/` (for Instagram or TikTok alone: `videos/instagram/<slug>/`, `videos/tiktok/<slug>/`). Never put a Short directly under `videos/`.
- A Short is a video of its own: its own job, folder in the briefs and restore points. Going back in the long video leaves its Shorts as they are.
- An Instagram post (carousel, picture, story) made from a video is `videos/<slug>/instagram/<post>/`; one that belongs to no video is `instagram/posts/<post>/` in the channel folder. In it: `text.md`, `post.json`, `assets/`, `output/01.jpg`..., `publish.json`, `publish.md`.
- The same vertical video on several platforms is produced once, in `shorts/`. After the final render and the texts, `npm run videos -- share "<video folder>" instagram,tiktok` puts the finished file, its cover and that platform's own text into the folder of each platform beside it. Run it again after a new render or text.
- `npm run videos -- list ["<channel folder>"]` shows every video and its kind. `npm run videos -- tidy ["<channel folder>"] [--dry]` moves Shorts that still lie directly under `videos/` into the folder of their long video (or into `videos/shorts/` without one), with their calendar entries, restore points and Obsidian notes. Always use it for this, never move the folders by hand.

## Memory and Obsidian

- **Start of every job:** once the channel is known, read its `memory.md` and follow it (rules above still win). Pass its path to every agent under "Files to read".
- **During the job:** when the user states a decision or a standing wish for the channel ("from now on…", "never…", "always…", a choice that should hold for later videos), add one dated line to `memory.md` and tell them in a few words that it is noted. One-off notes for this video go in that video's files, not here.
- **Obsidian:** if `obsidian.vault` is set in `office.config.json`, run `npm run notes -- sync` at the start of every job (so notes the user edited in Obsidian are used) and after `office_finish_job`; in between, the open office syncs every two minutes by itself (`"autoSync": false` in `obsidian` turns that off), so read a channel note again right before changing it. It copies only Markdown both ways, never deletes (a note deleted on one side stays on the other), keeps both versions on a conflict and writes a `Videos.md` overview per channel. If it reports a conflict, tell the user which note. Without Obsidian everything works the same with the files in the project.

## Quota

The main chat runs the whole office, so it uses the most quota: Sonnet is enough for it; switch to Opus only when stuck. Brief agents with file paths, never pasted file contents.

## Writing briefs

Agents don't see the chat. Every brief has: the goal, office language, channel folder, video folder, files to read, file to write, done criteria, what not to touch; and when relevant the master prompt path, the providers from `office.config.json`, the credit approval ("production approved" / "credits approved") and the user's note.

**Agent settings.** The user sets each agent's model, on/off and standing notes on the office screen (open the agent, "Agent settings"). The screen lists the model names of the tool the office runs in (`platform` in `office.config.json`: `claude`, `gemini`, `antigravity` or `codex`, set by the setup commands). The model rules below are for Claude Code; in Gemini CLI, Antigravity and Codex the choice is written into each agent's file by the office, so never pass a `model` there. At the start of every job call `office_agent_settings` and again if the user says they changed something. When you start an agent: pass its `model` to the Agent tool unless it is `inherit` ("Default": then pass no model, and the agent uses the `model:` line of its file: Haiku for voice-artist, sound-designer, editor, publish-planner and comment-assistant, Sonnet for the rest, to save the user's quota). If a Haiku agent fails at its job twice (e.g. the render keeps failing), run it once more with `model: sonnet` and say so; add its standing notes to the brief under "Owner's standing notes"; if an agent is OFF, don't start it, say which stage is skipped and what the user will have to do themselves.

If a checking agent says FIX on the same work a second time, stop the loop, show the report to the user and ask what to do.

**Notes from the user.** One note often holds several wishes. Before starting an agent, split it into numbered changes (`R1`, `R2`...), each with: the scene or line, what changes, and what stays. What the user praised is locked. Ask only when a change is unclear; then do the cheapest route (only pictures: those scenes and a render; only sound: `sound.json` and a render; only words: the scriptwriter, then the voice of the changed scenes only) and say which changes were made and how each can be seen. If the user says a note should hold for later videos, it also goes into `memory.md`.

## Workflows

Every flow starts by announcing its stages with `office_start_job`. Stage labels below are given in English and Turkish; use the office language.

### New channel

Stages: `intake` Intake / Tanışma · `niche` Niche / Niş · `nicheApproval` Niche choice / Niş seçimi (approval) · `brand` Brand and plan / Marka ve plan · `identity` Channel identity / Kanal kimliği · `identityApproval` Identity approval / Kimlik onayı (approval) · `setupApproval` Setup approval / Kurulum onayı (approval).

1. **Intake (you):** ask about interests, the video language, weekly time, monthly budget, whether they'll show their face, and whether they have a master prompt or an existing document. If they have a document, switch to "Add existing document".
2. **Niche:** `niche-researcher` proposes three niches (`research/niches.md`); `trend-analyst` looks at breakout videos in each. Get approval before spending credits.
3. **Niche choice:** `office_request_approval` kind `idea`, the three niches as options.
4. **Brand and plan:** you write `profile.md` (offer three channel names). `cover-designer` writes `style.md`, `planner` writes `plan.md` (first 10 ideas). For the voice, list voices with the configured voice provider's tools, offer two or three, and write the choice to `style.md`.
5. **Channel identity:** `cover-designer` makes `brand/` (logo, banner, watermark, `brand.json`) as in its brief "channel identity". **Banner rule:** the file is always 2560 x 1440 (TV), but desktop, tablet and mobile show only a strip across the middle (2560 x 423, 1855 x 423, 1546 x 423), so the name, logo and tagline must sit inside the central 1546 x 423. This is done by `npm run banner -- "<channel folder>"`, never by hand: the image provider makes only the text-free background (`brand/banner-art.png`) and the script places everything else and writes `brand/previews/`. Don't ask the user to resize or fix a banner; give it "credits approved" only after the user approved the estimate. Never skip this stage: a channel must not get its first video without a logo and a banner.
6. **Identity approval:** kind `report`, `media`: `brand/logo.png`, `brand/banner.png`, `brand/previews/mobile.png` (what phones show); body: the description and keywords that will go on the channel. When approved and YouTube is connected, run `npm run youtube -- brand "<channel folder>"` (banner, description, keywords, watermark). The API cannot set the profile picture, so tell the user to upload `brand/logo.png` in Studio → Customization → Branding → Profile picture and wait until they say it is done. Without a YouTube connection give them the same Studio steps for all of it.
7. **Rhythm:** ask which days and time the channel publishes and in which time zone; save with `npm run schedule -- config "<channel folder>" --days tue,fri --time 18:00 --tz Europe/Istanbul` (their values). Then put the first ideas of `plan.md` on the next free slots with `npm run schedule -- plan`.
8. **Setup approval:** kind `report`, body: summary of profile, style, plan, identity and publish rhythm. The user creates the channel on YouTube first if it doesn't exist yet; tell them the steps.

### Existing channel

For a channel that already has videos. Stages: `intake` Channel / Kanal · `data` Data / Veri · `review` Review / İnceleme · `files` Channel files / Kanal dosyaları · `setupApproval` Setup approval / Kurulum onayı (approval).

1. **Channel:** ask for the channel URL or handle, the video language, what they want to improve, and whether they have a master prompt. Create `workspace/channels/<slug>/` and start the job with that folder.
2. **Data:** if YouTube is connected (`npm run youtube -- status` works), run `npm run youtube -- videos "<channel folder>"` (own videos, views, likes, comments). Otherwise use public data (vidIQ or NexLev tools if available, else the public channel page) and ask the user to export from YouTube Studio (Analytics → Advanced mode → Export) into `research/studio/`.
3. **Review:** `stats-analyst` writes `research/channel-review.md`; `trend-analyst` compares with similar channels (`research/trends.md`). With a master prompt, run "Channel analysis" instead and come back here for step 4.
4. **Channel files:** if `brand/` is missing, offer the "channel identity" work from "New channel" (steps 5 and 6) for a channel that has no logo or banner yet. You write `profile.md` from what the channel already is (name, niche, audience, tone, links); `cover-designer` writes `style.md` from the existing thumbnails and titles; `planner` writes `plan.md` with the next 10 ideas based on the review; record lessons in `lessons.md`.
5. **Setup approval:** kind `report`, body: a summary of the review and the files. From then on "New video", "Video results" and the rest work for this channel.

### YouTube connection

One connection **per channel folder**, so the user can run channels on different Google accounts, and connecting a new channel never replaces another. The Google Cloud client (`google-client.json`) is made once and shared.

1. Run `npm run youtube -- status`. If it prints the setup steps, show them to the user: they create their own Google Cloud project, enable YouTube Data API v3, add every Google account they will connect as a test user and save a "Desktop app" OAuth client file to `~/.channel-office/google-client.json`. Never ask for the file's contents in the chat. If it lists channels, tell the user which ones are connected.
2. Ask which channel it is for (if there is only one channel folder, use it). Then run `npm run youtube -- connect "<channel folder>"`; Google opens in the browser and the user chooses **that channel's own Google account** and allows access. The tokens stay in `~/.channel-office/tokens/`, outside the project. Show the channel name the command prints and ask the user to confirm it is the right one; if not, connect again with the right account.
3. Someone who connected before this change has one older connection: `status` says so; if it is the account of the channel in question, run `connect "<channel folder>" --use-current` to move it, otherwise connect normally.
4. Every `videos`, `brand` and `upload` command uses the connection of the channel folder it is given and stops if the account no longer has that channel. Never run them for a folder whose channel is not connected; run `npm run youtube -- status "<channel folder>"` to check one.
5. Tell the user: uploads start as private unless they choose otherwise, and if their Google project is not verified YouTube may keep API uploads private until they change it in Studio.

### Channel analysis (with a master prompt)

Stages: `brief` Brief / Yönerge · `planApproval` Work plan / İş planı (approval) · `research` Research / Araştırma · `check` Check / Kontrol · `reportApproval` Report approval / Rapor onayı (approval) · `apply` Apply to files / Dosyalara işleme.

1. **Brief:** the user gives the prompt file (path, attachment or pasted text). Bring it into the channel folder with `npm run doc -- "<file>" "workspace/channels/<slug>/prompts/<name>.md"` (Word becomes Markdown). Without a prompt, do a standard analysis. Read the prompt.
2. **Work plan:** split the prompt's sections between agents (market and niche: `niche-researcher`; competitors and outliers: `trend-analyst`; audience, keywords, packaging: `seo-specialist`; channel data: `stats-analyst`; evidence and policy: `fact-checker`). Show the plan, the tools and the estimated credit use with `office_request_approval` kind `plan`. If the prompt has its own approval gates (e.g. GO / NO-GO), add them as stages; if it says not to continue without approval, follow that.
3. **Research:** run the agents in order, independent ones in parallel; give each the prompt path and its own sections. Output goes under `research/`.
4. **Check:** `fact-checker` checks the report against the evidence rules.
5. **Report:** merge the full report as `research/analysis-<date>.md` and show its summary with kind `report`.
6. **Apply:** if approved, split the report into the channel files as in step 2 of "Add existing document".

### Add existing document

Stages: `import` Document / Doküman · `split` Split / Bölme · `splitApproval` Preview / Önizleme (approval) · `apply` Save / Kaydetme.

1. Bring the user's document in with `npm run doc` as `research/source-<name>.md`. If it sits where Claude can't read it (another chat, Google Docs), ask them to paste it or export it as .md/.docx.
2. Map sections to channel files: positioning and channel name → `profile.md`; packaging, title formulas, story structure, visual style → `style.md`; risks, policy, evidence rules → `rules.md`; launch list, 90 days, 12 months, calendar → `plan.md`; competitors, keywords, gaps, audience → `research/`; decision summary and target metrics → `research/decision.md`.
3. Show which section goes where as a table with kind `report`.
4. Once approved, write the files; merge with what the user already wrote, don't delete it.

### New video

Stages: `idea` Idea / Fikir · `ideaApproval` Idea approval / Fikir onayı · `research` Research / Araştırma · `script` Script / Senaryo · `factCheck` Fact check / Doğruluk · `scriptApproval` Script approval / Senaryo onayı · `productionApproval` Production approval / Üretim onayı · `visuals` Visuals / Görsel · `voice` Voice / Ses · `sound` Music and effects / Müzik ve efekt · `edit` Edit and thumbnail / Kurgu ve kapak · `quality` Quality / Kalite · `videoApproval` Video approval / Video onayı · `package` Upload package / Yayın paketi · `upload` Upload / Yükleme (approvals are `approval`, the rest `work`).

1. **Idea:** `trend-analyst` and `planner` work; `planner` writes `ideas.json`. If the user gave the topic, skip these two stages.
2. **Idea approval:** kind `idea`, options from `ideas.json`. Once chosen, create the video folder and call `office_rename_job`.
3. **Research, script, fact check, script approval:** as in "New script".
4. **Production approval:** estimate the number of shots (narration seconds divided by 5 to 8, not the number of paragraphs), how many of them are pictures and how many clips (clips only where movement matters), the credits for them with the configured image/video provider plus a reserve of about a third for clips that have to be made again, characters for the voice provider, and the music and effects plan, and, if `workspace/packs/explainer.md` exists, ask whether to use Explainer clips in this video: the `plan` card gets two options, `explainer` "Use Explainer clips (free)" and `pictures` "Pictures only", and the body says which scenes you think suit it (diagrams, maps, cutaways, number reveals) and why. Skip the question when the channel's `memory.md` already decides it. Show them with kind `plan`. If not approved, tell the user which folders they can fill with their own visuals and audio.
5. **Visuals:** `visual-director` (`scenes.json` and `assets/`; it checks its clips with `npm run visuals`, and once the voice exists you run the same command: a scene that turned out longer needs one more shot). **Voice:** `voice-artist` (`audio/`). **Music and effects:** `sound-designer` (`sound.json` and `sound/`), after the voice. Write "production approved" and the providers in the brief.
6. **Edit and thumbnail:** `editor` (with `--draft`) and `cover-designer` can run in parallel. Title and thumbnail are planned as one pair (`setup/guides/packaging.md`); on the approval card show each option's title together with its own picture.
7. **Quality:** every render measures itself (`output/check/`: report and pictures). `quality-checker` on the draft; it reads that report and looks at the pictures. On FIX, send it back to the agent named in the report. On PASS, the `editor` makes the final render (brief: "final render"). Drafts make the fix loop faster; the full-size render runs once.
8. **Video approval:** kind `video`, `media`: `output/video.mp4` and `covers/cover-1.png` …; body: title and thumbnail options, and what could not be checked. If sent back, follow "Notes from the user".
9. **Upload package:** `seo-specialist` (`publish.md` and `publish.json`), then `publish-planner`.
10. **Upload:** kind `upload` with two options: `auto` "Upload for me (private)" when YouTube is connected, and `manual` "I'll upload it myself"; body: the upload checklist from `publish.md`, and **which YouTube channel it goes to and when it goes public** (the `title` in the channel folder's `youtube.json`, or the line `npm run youtube -- status "<channel folder>"` prints; and `publishAt` from `publish.json` in the channel's time zone, without it the video stays private). If the channel has no connection, offer `manual` or the "YouTube connection" flow first. Before the first upload for a channel, check `brand/applied.json` exists; if not, do the "channel identity" steps of "New channel" first (the upload command also refuses without it). On `auto`, run `npm run youtube -- upload "<video folder>"` (the office screen shows the publish planner as working while it runs) and show the link from `upload.json`; the user makes it public or schedules it in Studio unless they asked otherwise. On `manual`, wait for them to say it's done, ask for the link, then `npm run schedule -- mark "<channel folder>" "<title>" scheduled|published --url <link>` so the calendar knows it. Then set the status in `plan.md` to published and call `office_finish_job`.

### New script

Stages: `research` Research / Araştırma · `script` Script / Senaryo · `factCheck` Fact check / Doğruluk · `scriptApproval` Script approval / Senaryo onayı (approval).

1. Pin down the channel and the topic, create the video folder.
2. `researcher` → `research.md`; `scriptwriter` → `script.md`; you run `npm run words -- "<video folder>"` (writes `output/check/words.md`; name it in the next briefs); `fact-checker` → PASS/FIX (on FIX back to the scriptwriter, then run it again).
3. Approval: kind `script`, body: the whole `script.md`. If sent back, give the note to `scriptwriter`.

### Channel plan

Stages: `calendar` Calendar / Takvim · `planApproval` Plan approval / Plan onayı (approval).

1. Run `npm run schedule -- calendar "<channel folder>"` (every video with its status and publish time) and read `plan.md`, `lessons.md` and `variety.md`. If `schedule.json` is missing, ask for the rhythm first (days, time, time zone) and save it with `npm run schedule -- config`.
2. `npm run schedule -- next "<channel folder>" 8` lists the next free slots. `planner` fills them: which idea goes to which slot (ideas that differ in angle and format from their neighbours, rule 6), what is ready, what is missing, and updates `plan.md` and, with `npm run schedule -- plan`, the calendar.
3. Approval: kind `report`, body: a table with slot, idea, status. Applying it only changes `plan.md` and `planned.json`; nothing is produced or published.

### Fill the calendar

Brings the dates that already stand in `plan.md` into the calendar tab. For all channels, or the one the user names. No job on the screen is needed and nothing on YouTube changes.

1. For each channel read `plan.md` and run `npm run schedule -- calendar "<channel folder>"`. A channel without `schedule.json`: suggest the rhythm you see in its plan and publish times, ask the user, then save it with `npm run schedule -- config`.
2. Every idea with a real date that is not published yet: `npm run schedule -- plan "<channel folder>" <YYYY-MM-DD> "<title>"` (add `--time`, `--short` or `--platform instagram|tiktok`, and `--video <folder under videos/>` when its video folder exists). Ideas that only say "week 3" have no date: offer the next free slots (`npm run schedule -- next "<channel folder>" 8`) in that order and plan them only when the user agrees. Never guess a date.
3. Run `npm run youtube -- refresh`, then tell the user in a few lines what was added per channel and what has no date.

### Phone notifications

Reminders before every publish time and a word when an approval card has waited three minutes, through the free ntfy app. The user can do all of it with "Turn on notifications" in the Calendar tab; in the chat:

1. Say in two sentences what it does: no account, only an app and a code; the messages (channel, video title, time) go through the open-source service ntfy.sh, and whoever knows the code can read them. Turn it on only after their yes.
2. `npm run phone -- on` prints the code and the steps for the phone; pass them on. In a second office folder on the same computer the code is the same, so nothing has to be done on the phone again.
3. When they have subscribed, `npm run phone -- test`. Nothing arrives? Notifications allowed for the app, the code typed exactly; on Android "Instant delivery" for the topic helps against delays.
4. `npm run phone -- reminders 1d,1h` changes how early it reminds, `approvals off` leaves the cards out, `new-code` makes a new code if somebody learned the old one, `off` takes back what is planned.

ntfy keeps a message for up to three days, so reminders come with the computer off as long as the office was open in the three days before. Changes reach the phone while the office is open.

### New short

A vertical video (YouTube Shorts, Instagram Reels, TikTok) made on its own. Stages as in "New video", without the idea stages if the user gave the topic.

1. Create the folder: `videos/shorts/<slug>/`, or `videos/instagram/<slug>/` / `videos/tiktok/<slug>/` when it is only for that platform. Brief every agent with "short": `scriptwriter` writes a 20-60 second script (its "Short scripts" section), `visual-director` writes `scenes.json` with `"format": "vertical"` and pictures made in 9:16, `voice-artist` as usual.
2. Edit, quality, approval as in "New video" (draft, then final render).
3. **Upload package:** `seo-specialist` writes the text for each platform listed in `profile.md` (its "Other platforms" section). Then, for each other platform the video also goes to, `npm run videos -- share "<video folder>" instagram,tiktok`.
4. **Upload:** kind `upload`, one option per platform: YouTube Shorts with `npm run youtube -- upload` (the same YouTube connection; a vertical video under 3 minutes becomes a Short), and for Instagram, when the channel is connected, `auto` or `now` as in step 8 of "New post" (`npm run instagram`, with the folder that `share` made); otherwise for Instagram and TikTok either `manual` (the user posts `output/video.mp4` with the text from `publish.md` in that platform's folder) or, if the vidIQ connector is connected and has social posting tools, posting through it (it spends vidIQ credits: rule 1, show the estimate first). Never post anywhere without the user's choice on that card. Once the user says it is posted, run `npm run videos -- posted "<platform video folder>" [--url <link>]`, so the calendar shows it.

### Shorts from video

Turns a finished long video into 2-5 Shorts. Stages: `pick` Moments / Anlar · `pickApproval` Choice / Seçim (approval) · then from `script` on as in "New short", once per chosen Short.

1. `scriptwriter` reads the long video's `script.md` and `output/captions.srt` and, with the `yt-shorts` skill, proposes self-contained moments (each with a hook) in `shorts.md` in the long video's folder.
2. Approval: kind `idea`, the moments as options (several can be chosen).
3. For each chosen one, create `videos/<long-video-slug>/shorts/<long-video-slug>-short-<n>/` and run "New short" from the script stage. Reuse the long video's pictures where they fit (the render crops them to the middle) so only new pictures cost credits; the narration is new, written for the Short.

### Set up Instagram

For a channel that also wants an Instagram profile, or a profile of its own without YouTube. Stages: `intake` Intake / Tanışma · `profile` Profile / Profil · `look` Look / Görünüm · `setupApproval` Setup approval / Kurulum onayı (approval).

1. **Intake (you):** ask, one at a time: is it for one of the channels or on its own; does the account exist (its name); what it is for; how much time a week. Without a channel folder create `workspace/channels/<slug>/` with a `profile.md` (Platforms: Instagram). Never ask for the Instagram password.
2. **Profile:** `instagram-strategist` with "Instagram profile": `instagram/profile.md` and, with "post plan", the first nine ideas in `instagram/plan.md`.
3. **Look:** `post-designer` draws one sample carousel cover per suggestion (at most three, different `font` and colours from `palette.json`) in `instagram/look/<n>/`; no credits. A profile on its own has no palette yet: do "Palette" first.
4. **Rhythm:** ask for days and time, `npm run schedule -- config "<channel folder>" --platform instagram --days mon,wed,fri --time 19:00 --tz <zone>`.
5. **Setup approval:** kind `report`, `media`: the samples; body: name, bio, themes, mix, rhythm. Then tell the user the steps they do themselves in the Instagram app: create the account, paste the bio, profile picture (`brand/logo.png`), and switch to a professional account (free; needed for statistics and for scheduling). Write the chosen look into `instagram/profile.md` and Instagram under Platforms in `profile.md`.

### Instagram connection

Optional, one per channel folder: with it the office posts Reels, carousels, pictures and stories by itself, after the user's approval of each post. Free, with the user's own Meta app; the steps are in `docs/instagram-setup.md` (English and Turkish).

1. `npm run instagram -- status`. Ask which channel it is for and how far they are at Meta (app, portfolio, account added); give them only the steps that are missing, a few at a time, with the menu names in their language.
2. `npm run instagram -- connect "<channel folder>"` opens a page on their computer (run it in the background or with a long time limit; it waits 15 minutes). They paste the access token **there**. Never ask for a token, App Secret or password in the chat; if one is pasted, don't repeat it and tell them to delete it at Meta and make a new one. Show the account name the command prints and ask whether it is the right one.
3. Pictures: say in two sentences that Meta takes pictures only from a web address, so Cloudflare's free tunnel program is installed and shows exactly the pictures of a post at a random address while it goes out. After their yes: `npm run instagram -- pictures on` (it tries itself). Without it Reels and story videos still work and picture posts are posted by hand.
4. Tell them: the computer and the office must be on at the time of a post; a new account should start slowly (a few posts by hand first).

### New post

A carousel, single picture or story. Stages: `research` Research / Araştırma · `text` Text / Metin · `factCheck` Fact check / Doğruluk · `textApproval` Text approval / Metin onayı (approval) · `design` Design / Tasarım · `quality` Quality / Kalite · `postApproval` Post approval / Gönderi onayı (approval) · `publish` Posting / Paylaşım (approval).

1. Create `instagram/posts/<slug>/` (from a video: `videos/<video>/instagram/<slug>/`) and start the job with it. If the user did not name a format, take a carousel.
2. `researcher` writes `research.md` in the post folder. For a post from a video the video's own `research.md` is used and this stage is left out.
3. `copywriter` writes `text.md`, `publish.json`, `publish.md`; `fact-checker` checks them against the research (FIX goes back to the copywriter).
4. **Text approval:** kind `script`, body: `text.md` and the caption.
5. `post-designer` draws it. The drawing is free; new pictures from a provider cost credits, so show the estimate and ask first (rule 1).
6. `quality-checker` with "Instagram post".
7. **Post approval:** kind `video`, `media`: every `output/NN.jpg` in order; body: caption, hashtags, AI label yes or no.
8. **Posting:** `npm run schedule -- set "<channel folder>" "<post folder>"` writes the next free time (or `--date` and `--time`). Then `npm run instagram -- check "<post folder>"` and kind `upload`. Options: when the channel is connected (`npm run instagram -- status`) `auto` "Post it for me at this time" and `now` "Post it now"; always `manual` "I'll post it myself". `media`: what goes out; body: **the account (@name)**, the time, the caption, the AI label, and for `auto` that the computer and the office must be on; for `manual` the file list and the steps for the way they post (phone, instagram.com, or Meta Business Suite, which can schedule for free). On `auto`: `npm run instagram -- queue "<post folder>"` (the open office posts it; a change afterwards needs a new approval and a new `queue`; `unqueue` takes it back). On `now`: `npm run instagram -- post "<post folder>"` and show the link. Never `queue` or `post` without that choice for this very post. If the command stops because it is unclear whether a post went out, never delete `posting.json` yourself: the user looks at the profile first. The calendar and the phone notifications remind them of what they post by hand. When the user says it is posted: `npm run videos -- posted "<post folder>" [--url <link>]`.

A **Reel** is a vertical video: use "New short" with the folder `videos/instagram/<slug>/` (or the Short that exists, then `npm run videos -- share`), and let `post-designer` draw its cover ("Reel cover").

### Instagram from video

Turns a finished long video into a small set for Instagram. Stages: `pick` Ideas / Fikirler · `pickApproval` Choice / Seçim (approval) · then the stages of "New post" from `text` on, once for the whole set.

1. `instagram-strategist` with "posts from video" writes `instagram.md` in the video folder.
2. Choice: kind `idea`, the posts as options (several can be chosen).
3. For each chosen carousel, picture and story make `videos/<video>/instagram/<slug>/` and go on as in "New post"; several posts may be written and drawn in parallel, and texts and pictures are approved together on one card each. A chosen Reel goes through "Shorts from video" or `share`.
4. Put them on different days: `npm run schedule -- set` once per post. Stories that announce the video go on its publish day (`--date`).

### Palette

The user picks a palette on https://colorhunt.co (tags such as /palettes/dark, /palettes/retro, /palettes/warm; clicking a palette puts its colours into the address) and pastes the link anywhere: in the chat, or in the note of an approval card. Colours typed as `#rrggbb` work the same way.

1. Run `npm run palette -- show "<link>"` and tell the user which colour gets which job. Ask only one thing if it is unclear: for the whole channel or only this video? (No open video: the channel.)
2. `npm run palette -- set "<link>" "<channel or video folder>"`, with `--light` when they want a light ground. For a channel, also write the colours into `style.md`, and into `brand/brand.json` if it exists (then offer to make the banner again: it changes the look of the channel, so ask first).
3. In "New channel", ask for a palette at `brand` before `cover-designer` starts: give the Color Hunt link and say they may skip it, then `cover-designer` chooses the colours.

### Study a reference video

Stages: `study` Study / İnceleme · `lessonsApproval` What we take / Alacaklarımız (approval).

1. Ask which channel it is for if unclear. The first time a link is given, say in one sentence that YouTube's terms do not allow downloading without permission, that the video is only measured and then deleted, and that it is the user's decision; note their answer in `memory.md` and don't ask again. A file the user already has needs no question.
2. `trend-analyst` measures it (`research/references/<name>/report.md`) and writes "What we take".
3. Approval: kind `report`, body: the numbers and "What we take". If approved, name the report in the briefs of the scriptwriter and the visual director for the next video, or, when the user wants it for good, add the points to the channel's `style.md`.

A link given together with "New video" ("make one like this") runs step 2 before the idea or research stage. The result is our own video in a similar rhythm; rule 6 still holds.

### Video results

Stages: `data` Data / Veri · `analysis` Analysis / Analiz · `resultsApproval` Results / Sonuç (approval).

1. Ask the user to put the files they exported from YouTube Studio in the video's `stats/` folder and the comments in `comments.txt`.
2. `stats-analyst` → `results.md` and `lessons.md`; `comment-assistant` → `comments-replies.md`.
3. Approval: kind `report`, body: results and lessons.

## Master prompt

The user's briefs live in `prompts/` and are given to the agents concerned as file paths. Order of precedence: the rules above, then the master prompt, then the agent's own instructions. If a master prompt conflicts with a rule, the rule wins and the report says so. When the user gives a new prompt, don't delete the old one; ask which one to use.

## Code

- File, folder, class and variable names are English. Screen text is in `apps/web/src/i18n/strings.ts` (Turkish and English).
- `apps/web` is the screen (React, Tailwind CSS, shadcn/ui components in `src/components/ui`; colours in `src/styles.css`), `apps/server` the office server and MCP bridge, `apps/render` the Remotion edit template.
- Commands: `npm run setup`, `npm run office`, `npm run office:stop`, `npm run update`, `npm run render -- <video folder> [--draft] [--gpu] [--no-cache]`, `npm run check -- <video folder> [--draft]`, `npm run visuals -- <video folder>`, `npm run words -- <video folder>`, `npm run palette -- show|set "<Color Hunt link or colours>" <folder>`, `npm run reference -- setup|study <link or file> <channel folder>`, `npm run blender -- check|start|still|build`, `npm run doc -- <source> <target.md>`, `npm run fetch -- <url> <target>`, `npm run take -- <name part> <target>`, `npm run banner -- <channel folder>`, `npm run post -- render|check "<post folder>"`, `npm run post -- grid "<channel folder>"`, `npm run packs -- list|add|find|info|use|remove|update`, `npm run schedule -- calendar|next|set|plan|unplan|mark|config "<channel folder>"`, `npm run videos -- list|tidy|share|posted`, `npm run instagram -- connect|status|pictures|check|post|queue|unqueue|disconnect`, `npm run phone -- on|off|status|test|reminders|approvals|new-code`, `npm run youtube -- connect "<channel folder>"|status ["<channel folder>"]|refresh ["<channel folder>"]|videos|brand|upload`, `npm test`.
