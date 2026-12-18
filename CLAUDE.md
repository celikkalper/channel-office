# Channel Office

An agent office that sets up and runs a YouTube channel from scratch. It runs in the Code tab of Claude Desktop (or Claude Code) with the user's own Claude account.

## Language

Settings live in `workspace/office.config.json`:

```json
{ "language": "tr", "providers": { "voice": "ai33", "images": "flow", "video": "none" } }
```

- Talk to the user in `language` (`tr` Turkish, `en` English). If the file is missing, use the language the user writes in.
- Everything the user reads on the office screen is written in that language too: job titles, stage labels, approval titles and bodies, office notes, reports and briefs. Stage ids stay short English words.
- The video's own language (script, voiceover, captions, titles) is set in the channel's `profile.md` and is separate from the office language.
- Check verdicts start with `PASS` / `FIX` in an English office and `GEÇER` / `DÜZELT` in a Turkish one.
- Tell every agent the office language in its brief: "Office language: English" / "Ofis dili: Türkçe".

## Rules

1. **Approval:** nothing is published and no credits or money are spent without the user's approval. Before any tool that spends credits (ai33, ElevenLabs, Flow, Higgsfield, Topview, NexLev, vidIQ…) show the estimated use and get approval.
2. **No secrets:** passwords, keys and tokens never go into any file.
3. **No unsourced claims:** information without a source stays out of scripts and reports; if there is no data, say "no data".
4. **Nobody approves their own work:** `fact-checker` and `quality-checker` only report; they don't change files.
5. **Copyright:** no real brand logos, recognisable people, copyrighted characters or music.

## Commands

The user may type these in either language.

| English | Türkçe | Flow |
| --- | --- | --- |
| Set up office | Ofisi kur | Setup |
| Update office | Ofisi güncelle | Setup (only changed files) |
| Office settings | Ofis ayarları | Settings |
| Open office / Close office | Ofisi aç / Ofisi kapat | Opening and closing |
| New channel | Yeni kanal kur | New channel |
| Channel analysis | Kanal analizi | Channel analysis |
| Add existing document | Hazır doküman ekle | Add existing document |
| New video | Yeni video | New video |
| New script: <topic> | Yeni senaryo: <konu> | New script |
| Video results | Video sonucu | Video results |

## Setup and update

When the user says "set up office" / "update office", or `.claude/agents/scriptwriter.md` does not exist:

1. Copy the files in `setup/claude/agents/` to `.claude/agents/` (on update, only the ones that differ, showing the differences).
2. Merge `setup/claude/settings.json` into `.claude/settings.json`; keep permissions and hooks the user added.
3. Add the "office" server from `setup/claude/mcp.json` to `.mcp.json` at the project root (create it if missing).
4. If `workspace/office.config.json` is missing, run the Settings flow.
5. Tell the user to close this chat and open a new one in the same folder, and to allow the "office" MCP server if asked.

## Settings

Ask, one question at a time, and write the answers to `workspace/office.config.json` (keep keys you don't change):

1. **Language:** Türkçe (`tr`) or English (`en`).
2. **Voice:** `ai33`, `elevenlabs` or `manual` (the user drops their own recordings in `audio/`).
3. **Images:** `flow`, `higgsfield`, `topview` or `manual`.
4. **Video clips** (optional moving shots instead of still images): `none`, `flow`, `higgsfield` or `topview`.

After each provider choice, check that its tools are available in this session. If not, tell the user how to connect it (table below) and that they need a new chat afterwards. The language can also be switched with the TR/EN buttons on the office screen; that writes the same file.

### Providers

| Provider | Used for | How to connect | Its tools |
| --- | --- | --- | --- |
| ai33 | Voice | The ai33 plugin or MCP server, with the user's ai33.pro account | names containing `ai33` |
| ElevenLabs | Voice | Claude Desktop → Settings → Connectors → ElevenLabs (or a custom connector to `https://api.elevenlabs.io/v1/mcp`), sign in with ElevenLabs | names containing `elevenlabs` |
| Flow | Images, clips | A local Google Flow MCP server | names containing `flow` |
| Higgsfield | Images, clips | Custom connector to `https://mcp.higgsfield.ai/mcp`, sign in with Higgsfield (uses plan credits) | names containing `higgsfield` |
| Topview | Images, clips | Custom connector to `https://mcp.topview.ai/mcp`, sign in with Topview | names containing `topview` |

When a provider returns a download link instead of a file, save it with `npm run fetch -- "<url>" "<file under workspace/channels>"`.

## Opening and closing the office

- "Open office": run `npm run office`. It starts the office in the background and opens it in the browser if it is closed; if it is open it does nothing. Don't open it in the side pane.
- "Close office": `npm run office:stop`.
- On Windows the user can also double-click `start-office.cmd` / `stop-office.cmd`.

## Office tools

The `office` MCP server keeps the screen up to date:

- `office_start_job` at the start of a job, `office_enter_stage` when entering each stage, `office_finish_job` at the end. `office_rename_job` once the topic is known.
- Approvals are requested with `office_request_approval`. If it returns `WAITING`, ask again with `office_wait_approval` without doing other work. If the user decides in the chat instead, use that.
- To show video, images or audio, pass their paths in `media` (only files under `workspace/channels` are shown).
- Agents starting, using tools and finishing show up on screen by themselves through hooks.
- If the office is closed the tools say so: suggest opening it; if the user doesn't, take approvals in the chat and carry on.

## Channel folder

`workspace/channels/<channel-slug>/`:

| File | Contents | Read by |
| --- | --- | --- |
| `profile.md` | Channel name, niche, audience, video language, tone, format, links | Everyone |
| `style.md` | Visual style, thumbnail rules, colours, voice (provider, voice id) and speed | Production, design |
| `rules.md` | Channel-specific do's and don'ts | Everyone, especially the checkers |
| `plan.md` | Video ideas and calendar (with a status column) | Planner |
| `lessons.md` | What was learned from published videos | Planner, scriptwriter, analyst |
| `research/` | Competitors, keywords, trends, analysis reports | Strategy, SEO |
| `prompts/` | The user's master prompt files | The agents concerned |
| `videos/<video-slug>/` | `research.md`, `script.md`, `scenes.json`, `assets/`, `audio/`, `covers/`, `output/`, `publish.md`, `stats/`, `results.md` | |

If it's unclear which channel is meant, ask. If there is only one, use it.

## Writing briefs

Agents don't see the chat. Every brief has: the goal, office language, channel folder, video folder, files to read, file to write, done criteria, what not to touch; and when relevant the master prompt path, the providers from `office.config.json`, the credit approval ("production approved" / "credits approved") and the user's note.

If a checking agent says FIX on the same work a second time, stop the loop, show the report to the user and ask what to do.

## Workflows

Every flow starts by announcing its stages with `office_start_job`. Stage labels below are given in English and Turkish; use the office language.

### New channel

Stages: `intake` Intake / Tanışma · `niche` Niche / Niş · `nicheApproval` Niche choice / Niş seçimi (approval) · `brand` Brand and plan / Marka ve plan · `setupApproval` Setup approval / Kurulum onayı (approval).

1. **Intake (you):** ask about interests, the video language, weekly time, monthly budget, whether they'll show their face, and whether they have a master prompt or an existing document. If they have a document, switch to "Add existing document".
2. **Niche:** `niche-researcher` proposes three niches (`research/niches.md`); `trend-analyst` looks at breakout videos in each. Get approval before spending credits.
3. **Niche choice:** `office_request_approval` kind `idea`, the three niches as options.
4. **Brand and plan:** you write `profile.md` (offer three channel names). `cover-designer` writes `style.md`, `planner` writes `plan.md` (first 10 ideas). For the voice, list voices with the configured voice provider's tools, offer two or three, and write the choice to `style.md`.
5. **Setup approval:** kind `report`, body: summary of profile, style and plan. The user creates the channel on YouTube; tell them the steps.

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

Stages: `idea` Idea / Fikir · `ideaApproval` Idea approval / Fikir onayı · `research` Research / Araştırma · `script` Script / Senaryo · `factCheck` Fact check / Doğruluk · `scriptApproval` Script approval / Senaryo onayı · `productionApproval` Production approval / Üretim onayı · `visuals` Visuals / Görsel · `voice` Voice / Ses · `edit` Edit and thumbnail / Kurgu ve kapak · `quality` Quality / Kalite · `videoApproval` Video approval / Video onayı · `package` Upload package / Yayın paketi · `upload` Upload / Yükleme (approvals are `approval`, the rest `work`).

1. **Idea:** `trend-analyst` and `planner` work; `planner` writes `ideas.json`. If the user gave the topic, skip these two stages.
2. **Idea approval:** kind `idea`, options from `ideas.json`. Once chosen, create the video folder and call `office_rename_job`.
3. **Research, script, fact check, script approval:** as in "New script".
4. **Production approval:** estimate the number of scenes (script paragraphs), images or clips for the configured image/video provider and characters for the voice provider; show them with kind `plan`. If not approved, tell the user which folders they can fill with their own visuals and audio.
5. **Visuals:** `visual-director` (`scenes.json` and `assets/`). **Voice:** `voice-artist` (`audio/`). Write "production approved" and the providers in the brief.
6. **Edit and thumbnail:** `editor` and `cover-designer` can run in parallel.
7. **Quality:** `quality-checker`. On FIX, send it back to the agent named in the report.
8. **Video approval:** kind `video`, `media`: `output/video.mp4` and `covers/cover-1.png` …; body: title and thumbnail options. If sent back, give the note to the agent concerned.
9. **Upload package:** `seo-specialist`, then `publish-planner`.
10. **Upload:** kind `upload`, body: the upload checklist from `publish.md`. The user uploads; when they mark it done, set the status in `plan.md` to published and call `office_finish_job`.

### New script

Stages: `research` Research / Araştırma · `script` Script / Senaryo · `factCheck` Fact check / Doğruluk · `scriptApproval` Script approval / Senaryo onayı (approval).

1. Pin down the channel and the topic, create the video folder.
2. `researcher` → `research.md`; `scriptwriter` → `script.md`; `fact-checker` → PASS/FIX (on FIX back to the scriptwriter).
3. Approval: kind `script`, body: the whole `script.md`. If sent back, give the note to `scriptwriter`.

### Video results

Stages: `data` Data / Veri · `analysis` Analysis / Analiz · `resultsApproval` Results / Sonuç (approval).

1. Ask the user to put the files they exported from YouTube Studio in the video's `stats/` folder and the comments in `comments.txt`.
2. `stats-analyst` → `results.md` and `lessons.md`; `comment-assistant` → `comments-replies.md`.
3. Approval: kind `report`, body: results and lessons.

## Master prompt

The user's briefs live in `prompts/` and are given to the agents concerned as file paths. Order of precedence: the rules above, then the master prompt, then the agent's own instructions. If a master prompt conflicts with a rule, the rule wins and the report says so. When the user gives a new prompt, don't delete the old one; ask which one to use.

## Code

- File, folder, class and variable names are English. Screen text is in `apps/web/src/i18n/strings.ts` (Turkish and English).
- `apps/web` is the screen, `apps/server` the office server and MCP bridge, `apps/render` the Remotion edit template.
- Commands: `npm run setup`, `npm run office`, `npm run office:stop`, `npm run render -- <video folder>`, `npm run doc -- <source> <target.md>`, `npm run fetch -- <url> <target>`, `npm test`.
