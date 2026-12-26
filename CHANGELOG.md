# Changelog

All notable changes are listed here. The project follows [Semantic Versioning](https://semver.org).

## 1.23.1

- The name of a department at the lower or upper edge of the 3D office ("Social media") is no longer cut off, also when the bar above the stages grows.
- Agents that work at the same time stand side by side in that bar on wide screens, so the office keeps its size.

## 1.23.0

- **The bar above the stages says what is happening right now:** the agent at work and its task, the stage the main chat is in, the render, or the card that waits for you. A finished render no longer stays there when the job has gone on.
- **Time left for every kind of work:** pictures, clips and recordings are counted as they arrive ("12/40 visuals, about 14 min left"). For other work the office uses how long the same agent or stage took before; without earlier runs it says so instead of guessing.

## 1.22.0

- **Every picture once:** a picture or clip that is used in two scenes, a clip that starts over and a clip that runs forward and then backwards are now found, with the scene and the second. The final render does not start until they are replaced (a draft still does). `npm run visuals -- "<video folder>"` checks it before any rendering, at no cost.
- **Several shots in one scene:** `shots` in `scenes.json` puts different pictures and clips under one long narration, so nothing has to be stretched. A clip that is slightly short plays a little slower; what is still missing is reported with the number of new shots needed.
- **End screen:** long videos end with 12 quiet seconds in the channel's colours, with room for the next video and the subscribe button. YouTube lets only you place those two in Studio; the upload checklist says where and from which second. `endScreen` in `scenes.json` changes the line and the length or turns it off.
- **Clips with hands and tools:** a new guide (`setup/guides/clip-prompts.md`) for prompts that say who holds what, where it touches and what happens then, with examples for axe, knife, flint and steel. The visual director starts from a checked still, looks at eight frames of every clip and replaces what is wrong; the quality checker treats a wrongly used tool as a reason to send the video back.
- The production estimate counts shots by the length of the narration and includes a reserve for clips that have to be made again.

## 1.21.3

- **Antigravity's current models:** the agent settings now say where Gemini Neon, Carbon, Helium and Hydrogen are chosen (in the chat's model selector; Antigravity's agent files take only the session's model, `flash` or `pro`) and which one we suggest for each agent.
- In Antigravity the light agents (voice, sound, edit, publish planning, comments) can now also be set to the session's model.

## 1.21.2

- **The office stays open when Antigravity opens it (Windows):** Antigravity ends everything a command started as soon as the command is done, so "The office is open" was followed by a closed office. On Windows the office is now started by Windows itself, apart from the program that asked for it; if that is not possible, it starts as before.

## 1.21.1

- **Restore points no longer fill the disk:** the office kept a copy of every rendered video at every stage and never cleaned up (tens of GB after a week). Rendered videos and files over 200 MB are not copied any more; going back leaves them where they are, and a new render costs no credits.
- One minute after the office opens, and once a day, it removes such copies made by older versions, points older than 30 days (the newest of every folder stays) and contents no point needs. Your finished videos in `workspace/channels/` are not touched.
- The half-size draft of a video (`output/video-draft.mp4`) is removed once the video is public and its final version is there.

## 1.21.0

- **The office posts to Instagram by itself:** Reels, carousels, single pictures and stories, through Meta's official interface and your own free Meta app. Say `Connect Instagram`; the setup is described step by step in `docs/instagram-setup.md`. Every channel has its own connection, and the access token is pasted on a page on your own computer, never in the chat.
- Every post needs your approval: "Post it for me at this time", "Post it now" or "I'll post it myself". If the text or a picture changes after your approval, it does not go out and the calendar says why.
- Meta's interface cannot schedule, so the open office posts when the time comes. If the computer was off, it still posts within three hours, later it only tells you. The phone says when a post is out or could not go out, if notifications are on.
- A post never goes out twice: after a lost connection the office first asks Instagram what became of it, and stops when that is unclear.
- Pictures: Instagram takes pictures only from a web address. `npm run instagram -- pictures on` (optional) shows exactly the pictures of a post at a random address while it is posted, through Cloudflare's free tunnel.
- The AI label, alternative texts and hashtags are sent along; a post without a decision about the AI label is not posted.
- Going back to an earlier restore point no longer forgets that a post is already out.

## 1.20.0

- **Instagram:** a new Social media department with three agents: the Instagram strategist (profile, themes, plan), the copywriter (slides, caption, hashtags, alternative text) and the post designer. Three commands: `Set up Instagram`, `Instagram from video` and `New post: <topic>`.
- **Posts drawn by the office:** `npm run post` turns a `post.json` into finished pictures: carousels, single pictures, stories and Reel covers, in the channel's palette, with four typefaces. The writing is real type, so it is never garbled and every language keeps its own characters; it makes itself smaller until it fits. No credits. It checks the post against Instagram's limits (slides, hashtags, caption, AI label) and can show how the newest posts look beside each other on the profile.
- Posts are in the calendar and in the phone reminders with their kind. Instagram can have a rhythm of its own (`npm run schedule -- config ... --platform instagram`), and `npm run schedule -- set` takes a fixed `--date` and `--time`. Posting is done by hand for now; the office gives the files, the text and the steps.
- A guide for the agents about what Instagram recommends, with its formats and limits: `setup/guides/instagram.md`.
- Instagram texts: at most 5 hashtags (Instagram's limit) and a reminder to switch on the AI label for realistic AI pictures, clips and voices.

## 1.19.0

- **Calendar, videos uploaded by hand:** a video you uploaded in YouTube Studio no longer stays an idea. For a connected channel the office reads the channel's 50 newest uploads and recognises planned ideas and finished videos by their title (capitals, signs and hashtags do not matter), with their real date, state and views.
- **Mark it yourself:** click a video in the calendar and choose "Uploaded, goes out at its time" or "Public", with a link if you like. A video marked for its time turns public in the calendar when the time comes. The mark can be removed, and YouTube's own answer always counts more. In the chat, or with `npm run schedule -- mark`, it works too.
- The open office asks YouTube by itself when it opens, every six hours and soon after a publish time, not only when phone notifications are on.
- A date in brackets after the channel name in `profile.md` is no longer shown as part of the name.

## 1.18.1

- **Phone notifications:** the code is no longer kept in the office's working file (`workspace/.office/phone.json`, never part of the repository), only in `~/.channel-office/`. The file cleans itself when the office opens.
- The setup window has a link that shows the sent messages on the computer, and says what to check when nothing arrives.
- **Setup in a folder with spaces in its name** (such as `Youtube Ofis`) failed on Windows while installing the Explainer Video packages. Fixed.

## 1.18.0

- **Notifications on your phone:** press "Turn on notifications" in the Calendar tab, install the free ntfy app and type the code (or scan it on Android). No account and no Google settings are needed. The phone reminds you 1 day and 1 hour before every publish time and says how the video stands ("ready, not uploaded"); Instagram and TikTok videos also ring at their time. The times can be changed.
- The phone also tells you when an approval card has waited three minutes. This can be turned off.
- Reminders are handed over up to three days ahead, so they come with the computer off too. Moving or removing a video moves or removes its reminders.
- With notifications on, the office asks YouTube for the current dates when it opens and every six hours, so dates changed in Studio reach the phone.

## 1.17.1

- **Title and thumbnail as one pair:** a new guide (`setup/guides/packaging.md`) for the cover designer. Both lead to one question, each does its own job, and each of the three options pairs them in another way. Every option passes a cover test before a picture is made. The SEO specialist keeps the approved pair together, and the quality checker tests it.

## 1.17.0

- **Calendar, colours by state:** public (green), scheduled (blue), private (grey), ready (amber), in production (purple) and idea (light grey) are told apart at a glance; unlisted videos have a state of their own. The channel is shown by its round badge or logo.
- **Calendar, channel buttons:** a chosen channel is filled with its colour and has a tick; one that is off is an empty dashed outline.
- **Calendar, long and short videos:** Shorts, Instagram and TikTok videos each carry a tag of their own colour, and each kind can be shown or hidden.
- **Video folders:** Shorts lie in the folder of the long video they were made from (`videos/<video>/shorts/`), with `instagram/` and `tiktok/` beside them; a Short of its own goes to `videos/shorts/`. `npm run videos -- tidy` moves Shorts made earlier, with their calendar entries, restore points and Obsidian notes (`--dry` only shows it). Folders that are not moved keep working. Going back in a long video leaves its Shorts as they are.
- `npm run videos -- share` puts a finished Short with the platform's own text into the Instagram and TikTok folders; `posted` marks it as posted in the calendar.
- A Short no longer takes a publish slot away from a long video.

## 1.16.2

- The AI tool at the top of the office screen is a label now, not a menu: the setup command of the tool decides it, so it can no longer be changed by accident.

## 1.16.1

- The website moved to a repository of its own, so it is no longer part of a download or clone of the office.
- The demo on the website shows three sample channels and their calendar.

## 1.16.0

- **Calendar, "Needs a look":** a video that goes out soon but is not uploaded comes first, in red. The rest is gathered per subject instead of repeating the same sentence for every channel.
- **Calendar months:** weeks without anything are drawn thin, so the full weeks are in sight; today has a frame and a label.
- **Channel colours:** a channel has the same colour in its tab and in the calendar. A channel with a logo keeps its logo, framed in that colour.
- **Top bar:** day/night and 3D/simple view are small icon buttons.
- **Agents:** only agents that work, wait or need attention show a state; "Idle" is no longer written next to everyone.
- **Simple view** now also shows all stages of the job, who works on what, and the latest results.

## 1.15.0

- **Smaller, calmer buttons** on the whole office screen: one small size everywhere, a little taller on phones so they stay easy to tap. Tabs, choices, menus and text boxes follow the same size.
- The office screen is now built with Tailwind CSS and shadcn/ui components. The colours, the 3D office and the way it works stay the same.
- The screen needs new packages: update with `npm run update` (after a plain `git pull`, run `npm run setup`).

## 1.14.0

- **Calendar of all channels:** a new tab before the channels. Month or list (a list on phones), a colour per channel, Shorts smaller and easy to hide. Every video shows its state: idea, in production, ready, scheduled, published. Click one for its thumbnail, date and links.
- **Free publish days** of each channel's weekly rhythm, and ideas that have a date but no video yet.
- **Needs a look:** videos without a date, publish days that are near while the video is not uploaded, two videos of one channel close together, videos that should be public but are not.
- **Refresh from YouTube:** reads the real date and state of uploaded videos, so changes made in Studio show too (`npm run youtube -- refresh`). It changes nothing on YouTube.
- "Fill the calendar" / "Takvimi doldur" in the chat brings the dates of the existing `plan.md` files into the calendar. New commands `npm run schedule -- plan` and `unplan`.

## 1.13.0

- **`npm run update`** (or double-click `update-office.cmd` on Windows): closes the office, applies the newest version, installs what is needed, refreshes the files of Gemini CLI, Antigravity or Codex, and opens the office again. Changes made in the folder are kept. If the new version changes the same lines, the folder stays as it was and the files are named. It does not start while a video renders.
- **"New version" on the office screen** when there is one, with how to update (`"updateCheck": false` turns the question to GitHub off).
- **Obsidian notes sync by themselves:** the open office does it every two minutes instead of only at the start and end of a job. A note somebody is still writing waits for the next round.
- A note deleted (or renamed) on one side no longer comes back from the other. A second conflict on the same note no longer overwrites the first saved copy, and the screen lists the copies left to compare.
- Coming from an older version: see "Updating" in the README; from now on one command is enough.

## 1.12.1

- **Time left counts down:** the render bar runs every second instead of standing still until the next percent. Setting the sound and measuring after 100% has its own line, and a render that was closed partway says so instead of waiting for ever.
- **Late approvals arrive:** a decision made on the screen while the chat no longer waits is kept and handed over with the chat's next office call. The card says when the chat is not waiting: decide, then write "continue" there.
- **Cards close by themselves** when the job goes on after an approval given in the chat (next stage, a new question, an agent or a render starts). Cards left open by an older version close when the office opens.
- **"The render failed" although the video was there:** the office kept a shown video open after the browser had let go of it, which can keep Windows from replacing the file. That is fixed, and a render now writes next to the old video and takes its place at the end, trying again while the file is in use. If it still fails, the screen says why, and the message goes away when the job moves on or a newer video is measured with `npm run check`.
- Bold text, code and line breaks in the approval card are shown as such.
- After updating: close the office, open it again, start new chats. In the Gemini CLI, Antigravity or Codex folder also run that tool's `setup:` command again.

## 1.12.0

- **Reading time:** `npm run explainer -- check` also measures whether writing in a drawn clip stays long enough to be read, and the render's check compares it with the real length of the scene (`[reading]` in the report).
- **Motion guide** (`setup/guides/motion.md`): energy, easing, which chart fits which numbers, and how to avoid the look of machine-made clips. The visual director reads it before drawing.
- **Ready Three.js models:** person, car, plane, robot and cat, in the video's own colours (`npm run explainer -- model`).

## 1.11.1

- The "Show sample" button is gone from the office screen: a sample video can be tried in the [live demo](https://framecrew.flagraph.com/demo/) on the website.
- New website in English and Turkish: [framecrew.flagraph.com](https://framecrew.flagraph.com) (its code is in `apps/site`).

## 1.11.0

**Two offices side by side, channels as tabs, several jobs at once, and a screen made for the phone first.**

- **Taken port:** if 5173/5174 are in use (another folder's office, an older version or any other program), the office opens on the next free address and keeps it for this folder (`workspace/.office/ports.json`). So a Claude folder and an Antigravity folder can both be open. Claude Code's hooks follow the address; open a new chat when the office says so.
- **Whose office is it:** the AI tool of the folder stands next to the name on the screen and in the browser tab's title. It is set by the setup, or chosen there; another tool working in the folder no longer changes it by itself. The model names in the agent settings follow it.
- **A tab per channel** of the folder, with its logo and what is going on (waiting for you, working, number of videos). A channel without a job shows its videos and their state. Work that has no channel yet has its own tab.
- **Several jobs at once.** Before, a second job wiped the first one's screen and its waiting approval. Now each has its own desks, feed, approvals, restore points and render bar, and the office tools take a `jobId`. Two jobs in one channel: the agents are told, so they re-read shared files before changing them; the same video twice stops and asks you.
- **Phone first:** one scrolling column with the channels always on top, the question for you before the scene, large buttons and a menu; from 960px wide the scene and the panel stand side by side.
- **Opening twice is safe:** two starts at the same moment no longer stop each other. `npm run office` shows the screen again if no browser has it open.
- **Renders take turns** within a folder. Two at once shared a temporary folder and could spoil each other; the second now waits and the screen says so.
- Closing the office while several jobs run asks first (`npm run office:stop -- --force` closes it anyway).
- After updating each folder: close its office, open it again, start new chats. In the Gemini CLI, Antigravity or Codex folder also run that tool's `setup:` command again.

## 1.10.1

- The office screen shows the running version next to the name; clicking it opens the release notes.

## 1.10.0

**Channel Office is now called Framecrew.** Only the name changed: your channels, settings, Obsidian notes and YouTube connections stay where they are (the folder `~/.channel-office/` keeps its name on purpose). The repository moved to `github.com/celikkalper/framecrew`; the old address leads there.

Ideas taken from [Vidbucks](https://github.com/eynalliomer/vidbucks) (MIT, see `THIRD_PARTY_NOTICES.md`), rewritten for this office. No Python and nothing else to install.

- **Measured quality check:** every render now measures itself and writes `output/check/`: black picture, stretches without change, flashes, silence, loudness, sound longer than the picture, format and resolution, repeated pictures, scenes cut on a timer, plus pictures of every scene and of the first 2.5 seconds. The quality checker reads the report and looks at the pictures; before, it only read files. By hand: `npm run check -- "<video folder>"`.
- **Even loudness:** the render brings the sound to -14 LUFS without touching the picture (`"render": { "loudness": -16 }` changes it, `false` turns it off).
- **Words check:** `npm run words -- "<video folder>"` runs before the fact check: places without a source, sentences copied from the channel's other videos, figures missing from `research.md`, worn-out phrases (Turkish and English), paragraphs and sentences that are too long, prompts that ask for writing in the picture.
- **Agents:** quality checker (pictures, priorities P0/P1/P2, strongest and weakest moment), fact checker, scriptwriter (writing for the ear), visual director (show the meaning, motion rules), editor, stats analyst (reading order, one change at a time) and trend analyst (outlier score against the channel's median).
- **82 more Explainer styles** (214 in all): neon tubes, ukiyo-e, thermal camera, stained glass, pixel RPG, blueprint, paper pop-up, x-ray, newsreel and more, in `setup/explainer/extra-styles.json`. They are guides (colours, fonts, signature, rules) that the visual director draws with the Explainer engine; `npm run explainer -- start <style> <project>` writes the first page. 20 styles that look like one of the engine's own 132 were left out.
- **Three.js for the agents:** the visual director draws its own 3D scenes, not only the ready styles, and the cover designer may draw a thumbnail in 3D. `npm run explainer -- start three <project>` writes a lit scene to begin with, `still` shows one frame, `setup/guides/threejs.md` has the rules.
- **Blender** (optional, off): `npm run blender -- check|start|still|build` renders a `scene.py` to a silent clip. Used only when the user asks for it.
- **Study a reference video:** `Study video: <link or file>` measures the edit of a video you like (cuts per minute, opening, shot lengths, colours, loudness, words per minute, pictures of the opening and the whole) with `npm run reference`. The download is deleted after measuring; only rhythm and structure are taken, and the words check fails a script that shares a sentence with it.
- **Palette from Color Hunt:** paste a [Color Hunt](https://colorhunt.co) link or colours (`Palette: <link>`), for the channel or one video. `npm run palette` gives every colour a job and makes sure writing can be read; pictures, drawn clips, thumbnails, logo and banner follow it.
- Notes from the user are split into numbered changes with what stays as it is.

## 1.9.0

- **Codex (ChatGPT) support, experimental and NOT TESTED:** `npm run setup:codex` sets the office up for OpenAI's Codex (ChatGPT desktop app, CLI, IDE) next to Claude Code, Gemini CLI and Antigravity. It writes `AGENTS.md` (follow CLAUDE.md; spawn the named agent explicitly, because Codex starts subagents only when asked), the 16 agents as `.codex/agents/*.toml`, and `.codex/config.toml` with the `office` MCP server and hooks (`SessionStart`, `SubagentStart`, `SubagentStop`) that show agents on the office screen. Your own settings in those files are kept. Nothing here has been run in Codex yet; please report errors.
- Agent settings on the office screen list "fast / strong" for Codex. The model names behind them come from `codexModels` in `workspace/office.config.json` (default `gpt-5.4-mini` and `gpt-5.5`, examples from OpenAI's documentation); the choice is written into the agent's `.toml` file.
- `scripts/hook-forward.mjs --platform codex` tells the office which tool sent a hook; `platform` can now be `codex`.

## 1.8.1

- The agent settings on the office screen show the model names of the tool the office runs in: Haiku / Sonnet / Opus in Claude Code, Gemini Flash / Gemini Pro / the session's model in Gemini CLI, and fast tier / strong tier / the session's model in Antigravity (its subagents take tiers, not model names such as Neon or Carbon). The tool is saved as `platform` in `workspace/office.config.json` (written by `npm run setup:gemini` / `setup:antigravity` and kept current by the hooks).
- In Gemini CLI and Antigravity the chosen model is written into the agent's file, and the setup commands keep it when they are run again. Each tool remembers its own choice.

## 1.8.0

- **Render progress:** the office screen shows a percentage bar and the time left while a video renders (`render.mjs` reports to the office server; the estimate appears after the first few percent and is smoothed). The draft render and the final render both show it; a failed render is shown too. Nothing changes when the office is closed.
- **Canva** is a new `images` provider (`canva`): scene pictures and thumbnails with Canva's `generate-image`, editable thumbnails and title cards through `create-design` and `export-design`. Connect it in Claude's Connectors.
- **Explainer Video styles:** `npm run explainer -- add|update|list|info|sample|check|build|skill` brings in the 132 code-drawn 3D and animation styles of doorlessai/explainer-video (MIT) as silent clips a scene can use as its picture, at no credits. The visual director writes a small project per video, checks it and builds the clip.

## 1.7.0

- **Gemini CLI and Antigravity:** `npm run setup:gemini` and `npm run setup:antigravity` set the office up for Google's agent tools next to Claude Code: a shared `GEMINI.md` (follow CLAUDE.md, with the differences), the 16 agents converted to each tool's format (tools mapped, Antigravity light agents on the flash tier), the `office` MCP server, and command hooks. Existing settings, MCP servers and your own `GEMINI.md` text are kept; running it again updates in place.
- The office server understands Gemini CLI hooks (a subagent is a tool with its name) and Antigravity hooks (`invoke_subagent`), through `scripts/hook-forward.mjs`.
- New MCP tool `office_agent_status`: the main agent can show an agent starting or finishing (used in Antigravity, where subagents run in the background).

## 1.6.1

- Renders no longer take the whole processor: by default they use half of the cores at low priority (Chrome and ffmpeg included), so the computer stays usable. `"render": { "cores", "priority", "gpu" }` in `office.config.json` (asked in "Office settings") or `--fast` changes it.
- `--gpu` / `"gpu": true` now lets the graphics card both draw the frames (ANGLE) and encode the video. If the card fails on that computer, the render finishes with the processor and the card is not tried again (delete `apps/render/.cache/gpu-failed` to retry).

## 1.6.0

- **Faster renders:** the Remotion edit template is built once and reused until the code changes; most of the computer's cores are used; `--draft` renders at half size with fast encoding (`output/video-draft.mp4`) for the quality loop, and the full-size render runs once after the check passes. `--gpu` lets the graphics card encode (opt-in, because on some computers the encoder only fails at the end).
- **Timings:** when a job finishes, the office reports how long each stage and agent took (approval waiting counted apart) and keeps it in `timings.json` in the job folder.
- **Short vertical videos:** "New short" / "Yeni kısa video" and "Shorts from video" / "Videodan kısalar". Vertical videos get big word-by-word captions; the scriptwriter writes 20-60 second scripts; the SEO agent writes separate text for YouTube Shorts, Instagram and TikTok. YouTube Shorts upload with the existing connection; Instagram and TikTok are posted by the user, or through vidIQ's social tools if connected (with approval).
- **Channel memory and Obsidian:** each channel has a `memory.md` ("To remember") that is read at the start of every job and gets a dated line whenever the owner decides something for the channel. Optional Obsidian vault: `npm run notes -- sync` keeps the channels' notes in the vault both ways (Markdown only, never deletes, keeps both versions on a conflict) and writes a `Videos.md` overview per channel.

## 1.5.2

- Quota-saving default models: voice artist, sound designer, editor, publish planner and comment assistant run on Haiku; research, writing, design and checking agents on Sonnet. The office screen's model list now shows "Default (Haiku/Sonnet)" for each agent, and the setting can still be changed there.
- A Haiku agent that fails twice is run once more on Sonnet. CLAUDE.md recommends Sonnet for the main chat.

## 1.5.1

- Fixed: a full-screen template (`replace`) no longer ends in a black screen or vanishes in one frame. The picture stays underneath, the template runs for its own length (RenderComp states it) or the seconds you set, and fades out to the picture; the transition overlap is covered too.
- Fixed: 176 Remocn components that are stored as a single file broke `npm run packs -- use` for everyone after them. They are enabled correctly now, the right export is picked (not a duration constant), and an entry that cannot be built is skipped with a warning instead of blocking the others.
- Remocn transition effects (31 of them, such as swirl-dissolve) are not scene components; they are left out of the index and refused with a clear message.

## 1.5.0

- Automatic publish times: `npm run schedule` keeps each channel's weekly rhythm (`schedule.json`), the publish planner writes the next free slot as `publishAt`, no two videos share a slot, and the upload shows the time on the approval card. A publish time in the past is refused.
- New "Channel plan" / "Kanal planı" command: shows the calendar of all videos and fills the next slots with ideas that differ from their neighbours.
- `docs/youtube-setup.md`: step-by-step Google Cloud and YouTube connection guide in Turkish and English, with a problem table.

## 1.4.0

- Approvals given in the Claude chat now close the approval card on the office screen (`office_resolve_approval`); nothing keeps waiting in the browser.
- Fewer permission prompts: the settings that "Update office" merges allow all office commands, file work in the project, the connected providers and the browsers at once. Approvals for credits, uploads and publishing still happen in the office, and the agents still cannot read `~/.channel-office/`.
- Every video is its own: the scriptwriter writes a `treatment.md` (hook type, structure, pacing, angle) that must differ from the last 3 videos, the channel keeps a `variety.md`, and the quality checker says FIX on repetition.
- The render gives every video its own look (scene motion, 8 transitions, 5 caption styles, 6 colour grades), chosen from the video folder name unless `scenes.json` names them; `output/treatment.json` records what was used.
- Template packs: `npm run packs` adds RenderComp Free (50), React Video Editor Templates (81) and Remocn (700+) title cards, counters, charts and lower thirds (all MIT); a scene uses one with a `template` key. Optional remotion-superpowers plugin documented.

## 1.3.0

- One YouTube connection per channel: `npm run youtube -- connect "<channel folder>"` ties that folder to its own Google account, so channels on different accounts work side by side and connecting a new one no longer replaces the old one. `status` lists them, `status "<channel folder>"` checks one live.
- Upload, `brand` and `videos` use the connection of the channel folder they are given and stop if the account does not have that channel any more; the upload approval shows the channel name and `upload.json` records it. The channel folder gets a `youtube.json` (channel id and title, no secrets).
- An older single connection can be moved to a channel with `connect "<channel folder>" --use-current`.

## 1.2.1

- Banner: `npm run banner` builds the banner once, at TV size (2560 x 1440), with the logo, channel name and tagline always inside the central 1546 x 423 area that phones show. It also writes `brand/previews/` (TV, desktop, tablet, mobile). The image provider only makes the text-free background. `youtube brand` refuses a banner that is not 2560 x 1440.

## 1.2.0

- Agent settings: open any agent on the office screen to switch it off, choose its model (Haiku, Sonnet, Opus) or give it standing notes. Claude reads them at the start of every job (`office_agent_settings`) and applies them when it briefs the agent.
- Channel identity: new "Channel identity" and "Identity approval" stages in the new-channel flow. The cover and brand designer now makes a logo, a banner, a watermark and the channel description under `brand/`. `npm run youtube -- brand` puts the banner, description, keywords and watermark on the channel (the profile picture has no API; Studio steps are shown).
- Upload guard: `npm run youtube -- upload` refuses until the identity has been applied (`--skip-brand` overrides).
- Ctrl+C during an upload no longer leaves the publish planner "working".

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
