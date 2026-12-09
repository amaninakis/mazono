# Mazono screenshots

Real screens from the Mazono app (v0.50.1), running on a fictional demo grove, shown in generic
Android, iPhone, iPad and laptop frames (no brand logos).

- `hero/`: four devices together. Light and night (English), light (Greek). `-1600` files are
  smaller copies for a README.
- `devices/<lang>/<light|dark>/<screen>-<device>.png`: one framed device per file, transparent
  background with a soft shadow. Devices: `android`, `iphone`, `ipad`, `laptop`.
- `screens/<lang>/<light|dark>/<screen>-<device>.png`: the plain app screenshots, no frame.
- `tools/`: scripts that made all of this, so it can be redone after the app changes.

Screens: `home` (season at a glance), `log` (log work), `journal`, `oil` (pressings and stock),
`money`, `reports` (this year), `yield` (yield by pressing). Night mode: `home`, `log`, `oil`,
`reports` in English, `home` and `reports` in Greek.

The demo grove is invented: six fields, 550 trees, four seasons, three pressings so far this
season. The clock is fixed at 8:42 on 9 December 2026.

To redo: run the app (`npm run dev` in `app/`), then in `docs/screenshots/tools/` run `node seed.mjs en > demo-en.json`
(same for `el`), `python3 capture.py en light android,iphone,ipad,desktop home,log,...`,
then `frames.py` and `compose.py`. Paths inside the scripts point at `/home/claude/work`; change them.
