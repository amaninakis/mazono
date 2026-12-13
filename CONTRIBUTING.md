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
npm run server     # optional: the sync server on port 8787, for npm run dev
npm run typecheck
npm test
npm run build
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

See [Translating](README.md#translating) in the README.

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
