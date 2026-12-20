# Contributing to Mazono

Thanks for helping! Bug reports, translations and pull requests are all welcome.

1. **Read the [design document](docs/DESIGN.md)** first. It explains what the app should do,
   the roadmap, and the design rules every change should follow.
2. **For bigger changes, open an issue first** describing what you want to build, so we can agree
   on the approach before you spend time on it.
3. **Keep pull requests focused**: one feature or fix per pull request.
4. **Accept the [Contributor Licence Agreement](CLA.md)** in your first pull request: a bot asks you to
   comment with one sentence. You keep the copyright in your work; you allow the project to use it
   under the AGPL and under other licences (for paid plans and app stores). If part of your pull
   request comes from somewhere else, say where and under which licence.

Mazono is licensed under the [GNU AGPL-3.0-or-later](LICENSE). The name and logo are not; see
[TRADEMARKS.md](TRADEMARKS.md).

## Before you open a pull request

```bash
cd app
npm install        # also installs the pre-commit hook
npm run lint       # must report 0 problems (warnings count too)
npm run server     # optional: the sync server on port 8787 (data in app/data)
npm run dev        # http://localhost:5173 (talks to the server above, or works on its own)
npm run typecheck
npm test
npm run build
```

## Project layout

```
app/                 the web app (Vue 3 + TypeScript + Vite)
  src/core/          business logic, no UI (seasons, field progress, defaults) + tests
  src/db/            local database (Dexie / IndexedDB), multi-farm from the start
  src/i18n/locales/  translation files (en, el, es, it, pt, tr, fr, ar)
  src/screens/       Home, task form, Journal, Oil, Money, Reports, Settings (Vue single-file components)
  src/ui/            shared components (Stepper, Toggle, Modal, Toast, page swiping, sheets,
                     right-to-left helpers) and farm state
  src/sync/          sign-in and sync with the server (api, sync engine, account state)
app/server/          the server: Fastify + SQLite (Node's built-in), accounts, sync, backups
deploy/Caddyfile     optional HTTPS front for a public server (docker compose --profile https)
```

## Code style

The code follows [`@maninak/eslint-config`](https://github.com/maninak/eslint-config) (ESLint + Prettier,
configured in `app/eslint.config.mjs`). In short: no semicolons, single quotes, 2-space indent, descriptive
names (no one-letter names except `i`, `j`, `x`, `y`, `z`, `_`), function declarations instead of arrow
constants, no nested ternaries, explicit `public`/`private` in classes, multi-word component names.

- `npm run lint -- --fix` fixes most problems automatically.
- A pre-commit hook (simple-git-hooks + lint-staged) lints and fixes the files you commit.
- CI fails if `npm run lint` reports any problem.
- In VS Code, install the recommended extensions; the workspace settings fix files on save.

- Put business logic in `app/src/core/` with unit tests.
- Add every new user-facing text to every file in `app/src/i18n/locales/` (a test checks they match). If you cannot write a language, add the English text there and say so in the pull request.
- Keep weights in kilos and turn them into the unit shown only where they are displayed or typed (`showKg` / `saveKg`, `showPerKg` / `savePerKg` in `app/src/i18n`).
- Use logical CSS properties (`margin-inline-start`, `inset-inline-end`, `text-align: start`) so the layout mirrors in Arabic.
- Write dates with `dateLocale` (names) or `numericDate` (numbers) and numbers with `formatLocale`, so both follow the user's settings.
- Make sure the app still works offline and on a phone-sized screen.
- Remember that many users are not technical: use plain words and give every choice a sensible default.

## Translations

1. Copy `app/src/i18n/locales/en.json` to `app/src/i18n/locales/<code>.json` (e.g. `de.json`).
2. Translate the values (keep the keys and the `{{placeholders}}`). Use the words olive growers
   in that country use (the mill, the pressing, the yield, the mill's share), not a
   word-for-word translation.
3. Register the language in `app/src/i18n/index.ts` (`LANGUAGES` and `resources`),
   `LANGUAGE_CODES` and `FORMATS` in `app/src/core/locale.ts`, the `Language` type in
   `app/src/core/types.ts`, the unit presets in `app/src/core/units.ts` and the locales test.
4. If the language says "kilo" in its own way, add its word for pounds to `POUND_WORDS` in
   `app/src/core/weight.ts`. For a right-to-left language, set `dir` in `setLanguage`.

A test checks that every language has the same keys and `{{placeholders}}` as English
(Arabic also has its own plural forms: `_zero`, `_two`, `_few` and `_many`).

**Needs review by a native speaker who grows olives:** Español, Italiano, Português, Türkçe,
Français and العربية were written in December 2026 from official glossaries (International Olive
Council) and local farming sources, but no grower has checked them yet. Corrections are
very welcome.

The same thing always has the same name. In English and Greek (the full list, with notes, is in
[docs/DESIGN.md](docs/DESIGN.md)):

| English | Greek |
|---|---|
| net olive oil (after the mill's charges) | καθαρό ελαιόλαδο |
| olive oil produced | παραχθέν ελαιόλαδο |
| olives | καρπός (labels), ελιές (sentences) |
| pressing (a visit to the mill) | παραγωγή |
| mill (olive mill) | ελαιοτριβείο |
| farming year (the code's "season") | χρονιά / έτος |
| harvest | μάζεμα |
| own use or gift | ιδία χρήση ή δώρο |
| grove name | όνομα ελαιώνα |
| installation administrator | διαχειριστής εγκατάστασης |
| restore (server backups only) | επαναφορά |
| use again (archived items) | ξανά σε χρήση |

Always say olive oil, never just oil, except the short menu label (Λάδι / Oil). The other
languages use their growers' own words; DESIGN.md lists them.

## Releasing

Every pull request bumps the version in `app/package.json` (`npm version patch|minor
--no-git-tag-version`); merges to `main` publish the image as `ghcr.io/amaninakis/mazono:edge`.
A release is made by hand: **Actions → Release → Run workflow** (stage: alpha, beta or stable).
It tests the code, publishes the image as `:<version>`, `:<major.minor>` and `:latest`, tags
`v<version>` and makes a GitHub release with the changes since the last one and the
`docker-compose.yml` to install it, then updates the online demo on GitHub Pages (Actions →
Demo also does that alone; it needs Settings → Pages → Source: GitHub Actions, once). Servers
tell their installation owner within a day.
Bump the version before releasing again: a version is released only once.
