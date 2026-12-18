# Contributing

Thanks for helping. Issues and pull requests are welcome in English or Turkish.

## Getting started

```bash
npm run setup
npm run dev     # office server on 127.0.0.1:5174, screen on 127.0.0.1:5173
npm test
```

Without Claude the screen runs a sample job, which is enough for most UI work. To try live mode, follow the install steps in the README.

## Guidelines

- Names in code (files, folders, classes, variables, routes) are English.
- Every string a user reads on the screen goes in `apps/web/src/i18n/strings.ts`, in both Turkish and English. Agent and department names are in `apps/web/src/domain/catalog.ts`.
- Agent instructions live in `setup/claude/agents/` and the main workflow in `CLAUDE.md`. Keep them short and concrete; agents don't see the chat, so everything they need must be in the brief or the files they read.
- Keep the safety rules: no spending or publishing without approval, no secrets in files, the server only listens on 127.0.0.1, media only from `workspace/channels`.
- Add or update tests for behaviour changes and run `npm test` and `npm run build` before opening a PR.
- Never commit anything from `workspace/channels`, API keys, or generated media.

## Adding a provider

1. Add its id to `choices` in `apps/server/src/officeConfig.js`.
2. Describe how to connect it and how to recognise its tools in the Providers table in `CLAUDE.md` and both READMEs.
3. Tell `voice-artist`, `visual-director`, `cover-designer` or `sound-designer` how to use it, and where its files go.
