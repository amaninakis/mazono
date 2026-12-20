<p align="center"><img src="brand/logo.svg" alt="Mazono" width="420"></p>

# Mazono

> **Harvesting olives is hard work. Managing your grove shouldn't be.**

Mazono is an open-source app for olive growers. You log the day's work in the field in a few
seconds, and it keeps track of the harvest, the pressings at the mill, your olive oil and your
money, year after year. It runs on your own server and keeps working on your phone without signal.

The name comes from *μαζώνω* (ma-ZO-no), the word growers in Crete use for harvesting olives.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/hero/mazono-hero-dark-en-1600.png">
    <img src="docs/screenshots/hero/mazono-hero-light-en-1600.png" alt="Mazono on a phone, tablet and computer, shown in light and dark mode" width="900">
  </picture>
</p>

**Try it:** the [online demo](https://amaninakis.github.io/mazono/) opens on an example grove a
day before the end of its harvest. It runs only in your browser, so change anything you like.
**Reset example data** brings the example back, and **Clear example data** lets you try it with
your own fields.

## Made for the field

- Big buttons and steppers that work with dirty or gloved hands, and almost no typing.
- It learns as you go: the field you worked last, your usual mill, what each buyer charges, and
  how much your sacks really weigh, worked out from your pressings. Each entry is quicker than
  the last.
- It works offline and catches up when the phone has signal again.
- Eight languages, each with the words growers there use: English, Ελληνικά, Español, Italiano,
  Português, Türkçe, Français and العربية (right to left).

## What it does

- **Field work.** Harvest, pruning, fertiliser, spraying or tasks of your own, per field, with
  trees and sacks (or crates, bins, big bags). The home page shows how far the harvest has got.
- **Mill and olive oil.** Each pressing with its yield, the mill's share and the net olive oil,
  and where the olive oil is kept.
- **Money.** Expenses, olive oil sales and subsidies, with totals per year.
- **Reports.** This year against last, fields compared, yield by date, cost per kilo and
  records, each one also as a CSV file.
- **People.** Family and workers on their own phones, each seeing only what you allow.

The full tour is in [docs/FEATURES.md](docs/FEATURES.md).

## Run it

You need a small computer that stays on, with Docker: a Raspberry Pi, a NAS or the smallest
cloud server is enough. Mazono is still in alpha, so download a backup now and then.

**1. Install and start it.**

```bash
mkdir mazono && cd mazono
curl -fsSLO https://github.com/amaninakis/mazono/releases/latest/download/docker-compose.yml
docker compose up -d
```

It now runs on port 8080.

**2. Reach it over HTTPS.** Phones need HTTPS to install the app, work offline and sign in with
a fingerprint. Pick one:

- At home, with [Tailscale](https://tailscale.com): run `tailscale serve --bg 8080` and open
  `https://<machine-name>.<tailnet>.ts.net` on your phones.
- On a server with a domain: point the domain at it and run
  `SITE_ADDRESS=elies.example.org docker compose --profile https up -d`.

Plain `http://<server-ip>:8080` works too on your own network, without those extras.

**3. Create the administrator.** Open the app from your own network and choose a username and
password. Then add your fields, or load a grove from a backup file. (Opened from anywhere else,
it first asks for a setup code, which `docker compose logs mazono` shows.)

**Updating.** The app tells the administrator when a new version is out. Then run:

```bash
docker compose pull && docker compose up -d
```

Settings, backups, restoring, a forgotten password and security are in
[docs/INSTALL.md](docs/INSTALL.md).

## Documentation

- [What Mazono does](docs/FEATURES.md): the full tour, screen by screen.
- [Installing and running](docs/INSTALL.md): HTTPS, settings, updating, backups, a forgotten
  password and security.
- [Design](docs/DESIGN.md): what the app should become and why, the data model and the roadmap.
- [Brand guide](docs/BRAND.md): the name, logo, colours and words.
- [Contributing](CONTRIBUTING.md): development, code style, translating and releases.
- [Releases](https://github.com/amaninakis/mazono/releases): what changed in each version.

## Contributing

Bug reports, translations and pull requests are welcome. Start with
[docs/DESIGN.md](docs/DESIGN.md) (what the app should become, and why) and
[CONTRIBUTING.md](CONTRIBUTING.md) (development, code style, translating). The translations
other than Greek and English still need checking by growers who speak them.

## Roadmap

Next: Android and iOS apps, daily reminders, the field picked by where you stand, an equipment
log, tasks per tree, weather, a report for workers and spreadsheet import. Still to decide with
growers: several groves or groups of fields, better starting settings, and olive oil counted in
litres as mills do in Tunisia. Details are in [docs/DESIGN.md](docs/DESIGN.md).

## Licence

Copyright (C) 2026 Andreas Maninakis.

Mazono is free software: you can use, change and share it under the
[GNU Affero General Public License, version 3 or later](LICENSE) (AGPL-3.0-or-later).
If you run a changed version for other people, for example on a public server, you must offer
them its source code under the same licence.

- **Name and logo:** "Mazono" and its logo are not covered by the AGPL; see
  [TRADEMARKS.md](TRADEMARKS.md). You may run your own unchanged copy under the name, and say that
  your work is based on Mazono. A changed version (fork) must be published under its own name and
  logo. Ask first before offering Mazono as a service to others under its name.
- **Contributing:** contributors accept the [Contributor Licence Agreement](CLA.md) once, in their
  first pull request. You keep the copyright in your work; the CLA lets the project also offer
  commercial plans and app-store releases.
