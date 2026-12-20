<p align="center"><img src="brand/logo.svg" alt="Mazono" width="420"></p>

# Mazono

> **Harvesting olives is hard work. Managing your grove shouldn't be.**

Named after *μαζώνω* (ma-ZO-no), the word olive growers on the Greek island of Crete, Greece have used
for generations for harvesting their olives (see [the brand guide](docs/BRAND.md)).

Open-source, self-hosted app for olive growers: log field work in seconds, follow olive oil
production season by season, and compare fields and years.

**Made for the field, not the office.** Mazono is designed to get in your way as little as
possible while you work: big buttons and steppers that work with dirty or gloved hands, few
taps, and little or no typing. It learns from the way you work and fills in what it can for
you: the mill you use, the category of a business you buy from, the fee a buyer charges, the
choices you made last time, and how much your sacks or bins really weigh, worked out from
your pressings. So the next entry is faster than the last.

Available in **English**, **Ελληνικά**, **Español**, **Italiano**, **Português**, **Türkçe**,
**Français** and **العربية** (right to left), each with the words growers there use. Works
offline on your phone as an installable web app (PWA).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/hero/mazono-hero-dark-en-1600.png">
    <img src="docs/screenshots/hero/mazono-hero-light-en-1600.png" alt="Mazono on a phone, tablet and computer, shown in light and dark mode" width="900">
  </picture>
</p>

**Try it:** [the online demo](https://amaninakis.github.io/mazono/) opens on a made-up grove
with three years of work, pressings and money, one day from the end of the harvest. It runs only in your browser, so change
anything you like: **Start over** in the bar at the top brings the example back.

## What it does

Season's work is grouped by **farming year**: from the spring work to the end of the harvest and
the last pressing (possibly end of February), named by its year. Money is counted per calendar year.

### Home page

- **The season at a glance**: in the harvest, a ring of trees harvested with fields finished and
  where to carry on, plus the olives and olive oil so far. The rest of the year it shows the tasks in
  season (pruning, fertilizer as small rings; weed whacking as a checklist of fields), a countdown
  to the next harvest, and the olive oil in stock and sold this year.
- **This week** with a dot for each kind of work done; drag it sideways to look at earlier weeks.
- **The latest work and pressings**, one tap from changing them.
- **You feel the work add up**: every save pulses green, a finished field gets a small burst,
  the ring counts up when you get back to the home page, and finishing the harvest gets its own
  celebration. All of it calms down to simple fades when the phone is set to reduce motion.
- On a phone the menu is Home · Oil · **+** · Money · Reports, with the journal one tap away from
  the home page and Settings behind the gear at the top right. On a computer, a side menu.

### Field work

- **Quick setup**: language, currency, kilos or pounds, collection units (sack, half sack,
  crate, pallet bin, big bag, basket, bucket, trailer… or your own, with an optional approximate
  weight; the usual ones can be added later from Settings with one tap) and your fields with tree
  counts, in the order you usually work them. The currency and the weight unit are guessed from
  where you are (Tunisia → dinar, Türkiye → lira, United States → dollar and pounds).
- **Log work with the +**: the form slides up over the page you were on. The task for the season is preselected (harvest, pruning, fertilizer,
  weed whacking, or your own task types), and so is the field you worked last while it still has
  trees left. Each field shows how many trees are left; finished fields go to the end.
- **Harvest**: trees harvested and the units collected (mix several units, half steps). After saving
  you see units per tree for the day and the year's yield per tree. Entering trees is optional.
- **Field order**: set your own order in Settings, or let the app learn it for each task from the
  order you worked the fields in earlier years.
- **Journal**: day by day, with a month calendar showing a coloured dot for each task type.
  Tap an entry to change it; delete with undo.
- Swipe dates, months and years to step through them, and swipe between pages. Forms slide up
  over the page you were on and close with ×, a tap above them, or a drag down.

### Mill and olive oil

- **Pressings** (each visit to the mill): olives and olive oil produced with live yield (1/4.3 or
  %), acidity, receipt number and mill.
- **Charges kept in olive oil** (mill fee, bug spraying, VAT, or your own), each shown as % of the
  olive oil and filled in from your usual % if you set one. The **net olive oil** is calculated
  for you.
- **Where the olive oil went**: split it between the mill, home or your own places.
- **Harvest days → pressing**: tick the harvest days whose olives went to the mill (pre-ticked
  since the last pressing), or only part of a day. Olive oil is shared between fields in
  proportion to the olives, and the weight of each unit (e.g. per sack) is learned from your
  pressings.
- **Olive oil page**: year totals, every pressing, olive oil per field and per tree, and **olive
  oil in stock** by year and place, with moves (mill → home) and own use or gifts.

### Money

- **Expenses** with business name (remembered, with its category), amount, category and invoice no.
- **Olive oil sales**: buyer, kg and price per kg → total, with an optional fee (% or an amount,
  remembered per buyer). The olive oil is taken out of stock, by default from the oldest year at
  the mill, and you cannot sell more than you have.
- **Other income** such as subsidies or VAT refunds.
- **Totals** by calendar year: olive oil sales (kg and average price), other income, expenses,
  net result, an optional tax estimate, and the value of the olive oil still in stock.
- Amounts are in the grove's **currency** (€, ₺, DT, $…); changing it changes only the symbol.

### Reports

Every report reads the same way: a question, the answer in a few large numbers (with how they
changed, in words), one chart, then **Details** (the full tables and a CSV download) and
**How these are worked out**.

- **This year**: olive oil and olives so far, including what is still to come from olives not yet
  taken to the mill, trees and harvest days, compared with last year or the average.
- **Fields**: the fields ranked by olive oil or olives (per tree or per field) or yield, each against its
  own average; every field and year in a shaded table under Details.
- **Years**: the best year and the average, and a bar per year.
- **Yield**: the yield of each pressing by date, for up to three years, to help decide when to
  harvest.
- **Costs**: what each kilo sold left above break-even (all expenses minus all other income, per
  kg of olive oil), with break-even and the average price on one line, year by year.
- **Records**: records broken this year, the bests with a light touch, records within reach,
  lifetime totals and the numbers put another way.
- **CSV export** of every report, ready for Excel, in your number format and weight unit.

### Languages and formats

- **Eight languages**, chosen per phone. Each uses the words olive growers there use (*almazara*,
  *frantoio*, *lagar*, *sıkım*, *huilerie*, *معصرة*…), not a word-for-word translation. Arabic is
  right to left: the whole app is mirrored, swipes included; charts still run left to right.
- **Number format** (1.234,5 · 1,234.5 · 1 234,5) and **date format** (15/11/2026 ·
  11/15/2026 · 2026-11-15), chosen apart and available in every language.
- **Kilos or pounds**: everything you see and type follows your choice; the data is always kept
  in kilos, so you can switch at any time.

### People, sync and backups

- Run the server once (Docker) and every phone or computer signs in to the same data. The **first
  account** is the administrator.
- Phones keep working **without signal**; changes are sent when they are back online and reach the
  other devices within a minute (or with "Sync now" in Settings). If two phones change the same
  record, the newer change wins.
- Administrators add people with a temporary password and choose what each may **see** or
  **change** (Work, Oil, Money, Reports, Settings), or pick **Worker**, **Family** or **Accountant**.
  The server checks every change, and data someone may not see never reaches their phone.
- The Journal shows **who logged** each entry; what someone logged stays when they are removed.
- One installation can hold more than one grove. The installation administrator sees every account on the server
  (without other people's data).
- Stay signed in for 90 days, and see or sign out your **signed-in devices** in Settings.
  Wrong passwords are slowed down, and passwords that are easy to guess are turned down.
  The installation administrator sees a **security list** (new devices, password changes, blocked accounts, failed
  backups, low disk) with a dot on Settings when there is something new, and can get them as
  **phone notifications** (Settings → Security; the server needs to reach the internet for that).
  Sign in with a **passkey** (fingerprint, face or screen lock) once the app is on an https address.
  Changing your password signs out your other devices. The installation administrator can get a new password with a
  code from the server (`reset-owner`).
- The server keeps **14 daily backups** of its database, and any phone can save or restore a
  backup file (Settings → Data).

## Run it

### With Docker (home lab or server)

Hardware needs are tiny: any Raspberry Pi 3/4/5, NAS or the smallest VPS is enough. You need
Docker (with Docker Compose). Mazono is in **alpha**: expect changes, and download a backup now and then (Settings → Data).

**1. Install and start.** One file is all you need; Docker downloads the ready-made app
(for regular computers and Raspberry Pi):

```bash
mkdir mazono && cd mazono
curl -fsSLO https://github.com/amaninakis/mazono/releases/latest/download/docker-compose.yml
docker compose up -d
```

The app now runs on port **8080** of this computer.

**2. Make it reachable over HTTPS.** Browsers only allow offline use, "Install app" on the
home screen and secure sign-in over HTTPS. Choose one:

- **Home lab with Tailscale** (nothing opened to the internet):
  `tailscale serve --bg 8080`, then use `https://<machine-name>.<tailnet>.ts.net` on your
  phones (each phone needs the Tailscale app).
- **Public server with a domain:** point the domain's DNS to the server, then
  `SITE_ADDRESS=elies.example.org docker compose --profile https up -d`.
  Caddy runs in front and gets an HTTPS certificate automatically.
- **Plain http** (`http://<server-ip>:8080`) works too, on your own network or through a VPN
  such as Tailscale, which encrypts by itself. Everything else works; passkeys, notifications,
  offline use and installing need https. The app shows a warning about it, which can be
  dismissed.

**3. Create the administrator.** Open the app from your own network (your home network, or
Tailscale) and choose a username and password: that's all. The first account is the
installation owner.

If you open it from anywhere else, for example at a public domain, Mazono first asks for a
one-time setup code, so a stranger who finds a new server cannot take it over before you do.
The code is in the server's log:

```bash
docker compose logs mazono
```

```
 Mazono is ready to set up.
 Open it in a browser:
   http://<server-ip>:8080
 From your own network (home or Tailscale) no code is needed.
 From the internet, the setup code:  RM6-GCH-9TT
```

The code stays the same across restarts and stops working once the administrator exists. The
log also shows each address the setup page was opened at, and whether the code was needed. Set
`MAZONO_URL` (below) to have the log show your own address instead of `<server-ip>`.
Do not open the server to the internet with **Tailscale Funnel** until the administrator
exists: visitors through Funnel look as if they were on your own network.

If the installation owner ever loses their password, `docker compose exec mazono reset-owner`
prints a one-time reset code (see the sign-in screen's **Forgot your password?**).

**4. Add your data.** On the welcome screen after creating the administrator, either set up your
fields and collection units, or tap **Restore from a backup file** and choose a Mazono backup
(made with Settings → Data → Export backup). Everything goes to the server.

**5. Add people** in Settings → People: each person gets a temporary password, chooses their own
at first sign-in, and sees only what you allow.

**Settings** (optional), in a `.env` file next to `docker-compose.yml`:

| Setting | What it does |
| --- | --- |
| `MAZONO_PORT=8080` | The port on this computer (8080 if not set). |
| `MAZONO_URL=https://elies.example.org` | The address people open; shown in the log at setup. |
| `MAZONO_DATA_VOLUME=my_volume` | Keep the data in a Docker volume you already have. |
| `SITE_ADDRESS=elies.example.org` | The domain for the HTTPS front (`--profile https`). |
| `TRUST_PROXY=10.0.0.5` | Only if a proxy in front is not on this computer or a private network: its address (see Security). |

After changing `.env`, run `docker compose up -d` again.

**Updating**

```bash
cd mazono
git pull
docker compose up -d --build
```

Phones pick up the new version by themselves the next time the app is opened.

**Data and backups.** Data lives in the `mazono_data` Docker volume (`/data` in the
container): the database `mazono.db` and the last 14 daily copies in `backups/`. Never run
`docker compose down -v`: `-v` deletes the data volume.

- **Keep a copy elsewhere:** in the app, Settings → Data → Server backups → **Download a backup
  now** (or one of the daily ones). Keep it on another computer or drive.
- **Restore** (everything: every grove and account, as they were in that backup): in the app,
  **Restore** next to a backup, or **Restore from a file…**, then type the word asked for. The
  server keeps a copy of how things were first (`mazono-before-restore-…`), everyone is signed
  out, and every phone loads the restored data after signing in (changes they had not sent are
  dropped). If the app cannot be opened, do the same on the server:

  ```bash
  docker compose exec mazono restore-backup                          # lists the backups
  docker compose exec mazono restore-backup mazono-2026-11-24.db --yes
  ```

  To restore a file from elsewhere, copy it in first:
  `docker compose cp ./mazono-2026-11-24.db mazono:/data/backups/` .
- A single grove can also be saved and loaded as a file from any phone (Settings → Data →
  Export backup).

**Forgot the installation administrator’s password?** Nobody else can reset them, so the server
gives a one-time code. In the `mazono` folder run:

```bash
docker compose exec mazono reset-owner
```

It prints the installation administrator’s username and a reset code that works for 15 minutes. In the app tap
**Forgot your password?**, enter the code and choose a new password; every device is signed
out. Anyone else asks their grove's administrator for a new temporary password.

**Using it on one phone first?** If you used the app on its own before setting up the server,
open it on that phone at step 3: after the administrator is created it uploads everything the
phone holds.

### Updating

When a new release is out, the installation owner sees it on the home page and in Settings,
with what changed. To update, in the folder with `docker-compose.yml`:

```bash
docker compose pull && docker compose up -d
```

The data stays as it is, and phones pick up the new version the next time they open the app.
Every release is listed under [Releases](https://github.com/amaninakis/mazono/releases).

- To stay on one release, set `MAZONO_VERSION=0.56.0` in a `.env` file next to
  `docker-compose.yml`.
- To hear about new releases the server asks GitHub once a day (nothing else is sent). Set
  `MAZONO_UPDATE_CHECK=off` in `.env` to stop it.
- Installed with `git clone` before releases existed? Run `git pull` once, then update as
  above from then on: the data is kept, as the project's name stays `mazono`.
- Building from the source code instead: `docker compose -f docker-compose.yml -f
  deploy/build.yml up -d --build`.

### Security

What Mazono does on its own: passwords stored with scrypt and very common ones refused; wrong
passwords slowed down per address and per account; session cookies that page scripts cannot
read and other sites cannot use; changes sent from pages at other addresses refused;
permissions checked on the server for every change; strict browser security headers; setup
and the installation administrator’s reset only with codes shown on the server.

What is up to you:

- **Don't forward the port on your router.** Reach Mazono from outside only through Tailscale
  or the HTTPS front. To keep the plain-http port for this computer only (e.g. with
  `tailscale serve` or Caddy in front), change the `ports` line in `docker-compose.yml` to
  `"127.0.0.1:${MAZONO_PORT:-8080}:8080"`.
- **Plain http is for your own network or a VPN.** On a shared Wi‑Fi others could read
  passwords and data.
- **Proxies.** The visitor's address forwarded by a proxy is believed only from this computer
  or a private network (Docker, Tailscale serve, Caddy). If your proxy is elsewhere, set
  `TRUST_PROXY` to its address.
- **Downloaded backups contain everything**, password hashes too: keep them somewhere private.
- **Keep it updated** (see [Updating](#updating)): `docker compose pull && docker compose up -d`.
- **Phones stay signed in for 90 days** and keep the grove's data: use a screen lock. If a phone
  is lost, give that person a new password (Settings → People): it signs them out everywhere
  and removes their passkeys.
- **Whoever can use the server's computer can read or reset everything**: protect it like the
  data on it.

### For development

```bash
cd app
npm install
npm run server   # the sync server on port 8787 (data in app/data)
npm run dev      # http://localhost:5173 (talks to the server above, or works on its own)
npm run lint     # ESLint + Prettier (@maninak/eslint-config), must be clean
npm test         # unit tests
npm run build    # production build in app/dist
```

## Design and contributing

- [docs/DESIGN.md](docs/DESIGN.md) — what the app should become, the data model, every screen,
  decisions taken and the roadmap. Start here before proposing a feature.
- [CONTRIBUTING.md](CONTRIBUTING.md) — how to prepare a pull request.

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

## Translating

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

## Roadmap

Next: Android/iOS apps (Capacitor), daily reminders, location-aware default field, equipment log,
tasks per tree (numbered or NFC-tagged trees), weather, labour reports and spreadsheet import.
To be decided or confirmed with growers: several groves or groups of fields, a report for workers,
better defaults for a new installation, and olive oil counted in litres, as mills do in Tunisia.
Also planned: a shorter README, with the details moved into `docs/`.
See [docs/DESIGN.md](docs/DESIGN.md) for details.

## Licence

Copyright (C) 2026 Andreas Maninakis.

Mazono is free software: you can use, change and share it under the
[GNU Affero General Public License, version 3 or later](LICENSE) (AGPL-3.0-or-later).
If you run a changed version for other people, for example on a public server, you must offer them
its source code under the same licence.

- **Name and logo:** "Mazono" and its logo are not covered by the AGPL; see
  [TRADEMARKS.md](TRADEMARKS.md). You may run your own unchanged copy under the name, and say that
  your work is based on Mazono. A changed version (fork) must be published under its own name and
  logo. Ask first before offering Mazono as a service to others under its name.
- **Contributing:** contributors accept the [Contributor Licence Agreement](CLA.md) once, in their
  first pull request. You keep the copyright in your work; the CLA lets the project also offer
  commercial plans and app-store releases.
