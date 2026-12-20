# Mazono — Design

> **Harvesting olives is hard work. Keeping track of it shouldn't be.**

This document explains what Mazono is meant to become and why it is built the way it is. How it looks and sounds (name, logo, colours, words) is in [BRAND.md](BRAND.md).
Read it before opening a pull request for a new feature, so your change fits the plan.
For setup and development commands, see the [README](../README.md).

## Overview

Mazono is a self-hosted, open-source app that replaces the yearly olive spreadsheet. It lets you:

- log field work from your phone in under 30 seconds;
- record each mill extraction;
- track oil in storage and money in and out;
- compare fields and seasons over time.

**Goals**

- Fast daily logging in the field, one-handed, with poor or no signal.
- Link each day's harvest to the extraction it went into, so oil per field and per tree can be calculated.
- Know at any moment how much oil is stored, where, and from which season.
- Season and year-over-year statistics without manual formulas.

**Principles**

- One screen per task, smart defaults, minimal typing.
- Offline-first: data is saved on the device and syncs to the server when online.
- English and Greek from day one, every string translatable; since v0.46–0.47 also Spanish, Italian, Portuguese, Turkish, French and Arabic (right to left). Number format, date format, currency and kilos or pounds are each the user's choice, with defaults from their language and country.
- Web first (installable PWA), with a code structure that can be wrapped into Android/iOS apps later without a rewrite.

**Users are not technical.** Many growers are not tech-savvy. Using the app must need nothing beyond general familiarity with phone apps:

- Plain words in the grower's language, no technical terms on the main screens.
- Say **ελαιόλαδο** / **olive oil** in every text (genitive *ελαιολάδου*; with a possessive *το ελαιόλαδό σας*). The one exception is the short label under the drop icon in the bottom menu: **Λάδι** / **Oil**.
- Every setting has a sensible default; nothing is required except what the task needs.
- Self-hosting is done once by a helper (family member, cooperative, technician). The grower only opens a link and adds it to the home screen, with a short in-app guide for that step.
- Mistakes are easy to undo; nothing is lost by tapping the wrong button.

**Logging is never extra work.** The harvest is physically hard; the app must not add a chore on top of it. Recording a day takes a few taps with tired, dirty hands, and it should feel rewarding, almost like a game:

- Visible progress: each field fills up as trees are harvested; the season total grows with every save.
- Small rewards at the right moment: today's yield after saving, a short note when a field is finished, the season's numbers put another way ("this year's oil fills 6 bathtubs"), best day so far.
- No guilt: no nagging, no broken streaks, no red warnings for missed days. Reminders are gentle and stop when asked.

## Background: how growers track this today

The design is based on a real grower's spreadsheet covering several seasons. Its useful lessons:

| What growers track today | What it means for the app |
| --- | --- |
| Per extraction: olives kg, oil kg, yield, mill fee, bug spraying (Δάκος), VAT, final kg, acidity, oil stored | The extraction form needs all of these, including acidity. |
| Mill fee is usually 11–15% of the oil, bug spraying 0.4–1%, VAT 1.4–2%, often a fixed rate per mill and season | Charges can be entered as kg **or** auto-filled from a default %. |
| The harvest log has date, field, sacks, trees and the mill receipt number | The receipt number links harvest days to an extraction. Store it. |
| Half sacks (8.5, 1.5) | Unit quantities use 0.5 steps, not whole numbers only. |
| Oil per harvest row = extraction oil split in proportion to sacks | This is the allocation method (see below). |
| Some harvest rows have no tree count | The tree count per entry is optional. |
| Oil from earlier seasons is sold years later and kept in more than one place | Stock is tracked **per season (vintage)** and **per location** (mill, home). |
| Tax estimates and VAT refunds | Optional tax estimate setting; VAT refund is an income category. |
| Local weather station data | Optional weather data for reports (rain vs yield), later. |

## Platform and architecture

The app is a TypeScript PWA with a local database on the device and a small sync server (v0.5), and Capacitor will wrap the same code for Android/iOS, so one codebase covers all three.

| Layer | Choice | Why |
| --- | --- | --- |
| UI | Vue 3 (Composition API, `<script setup>`) + TypeScript + Vite, mobile-first. Nuxt (SPA mode) + Nuxt UI was considered: it would mean restyling every screen for little gain at this size, so it is not used for now; the lint setup works with either. | Approachable for new contributors; single-file components keep markup, logic and style together; the same code runs in the browser and in Capacitor. |
| Local storage | IndexedDB via Dexie | Works with no signal in the field; instant saves. |
| Sync (v0.5) | REST sync with per-record timestamps and UUIDs | UUIDs let records be created offline without ID clashes. |
| Server (v0.5) | Node + Fastify, SQLite by default | One small container; easy to back up. |
| Packaging | One Docker image (Caddy) + docker-compose | Home server, Raspberry Pi, NAS or VPS. |
| Mobile (later) | Capacitor wrapper of the same web app | No rewrite; adds native camera and notifications. |
| i18n | i18next with i18next-vue, one JSON file per language | Translators only edit JSON; plural forms per language (Arabic has six); a post-processor says pounds instead of kilos when chosen. |
| Licence | AGPL-3.0-or-later, with a CLA | Keeps forks and hosted copies open; the CLA keeps paid plans, paid features and app-store releases possible. The name and logo are protected separately (TRADEMARKS.md). MIT up to version 0.12.0. |

**Design rules (keep these in every PR)**

- All business logic (yield, allocation, stock, seasons) lives in `app/src/core/`, free of UI code, with unit tests.
- No server-only features in the core flows. The app must work fully offline.
- Touch targets are at least 48 px. Steppers must be usable with gloves.
- Text is never below 12 px, and only three font weights are used (400, 500, 600); hierarchy comes from size.
- **Light and dark**: Automatic (the phone's setting, the default), Light or Dark, chosen in setup and in Settings → General → Appearance, kept per phone like the language (`ui/theme.ts`). The dark colours hang off a `dark` class on the page, never `@media (prefers-color-scheme)`: write dark rules as `:where(:root.dark) .thing { … }` so they keep the same weight as the light rule. `public/theme.js` sets the class before the page is drawn, so there is no flash of the other theme.
- Dialogs work by keyboard too: focus moves in and stays in, Escape closes, focus returns to what opened them.
- **Drafts**: the work, production and money forms keep what was typed but not saved on the device (`core/drafts.ts`, `ui/draft.ts`), only the values changed from how the form started. Coming back shows "Continuing your unsaved entry" with *Start over*; leaving shows a gentle note that it was kept; saving clears it. Drafts older than 7 days are dropped.
- **Checking a box when you leave it** (forms with rules: account, new password, adding a person, dates): never while typing; the message goes as soon as it is corrected; saving checks every box and moves to the first problem (`ui/fieldChecks.ts`).
- **Settings in sections** (v0.60): `/settings` shows only a list of sections, each with a one-line summary, in groups (the full map of what goes where is under [Settings](#settings) → *Where each setting goes*); `/settings/<section>` shows one section with a back link. On a computer the list stays on the left. Archiving in lists is an icon on phones, icon and word on wider screens.
- **Swipe between pages**: swiping sideways on a page goes to the neighbouring tab of the bottom menu (left: the next one), from any page including the ones opened from a tab (a form's unsaved changes are kept as a draft, as always). The page follows the finger and the neighbouring page, drawn live but only to look at, comes in beside it; let go past a third of the width, or flick, and it opens, otherwise it springs back. Past the first and last tab it only stretches. Pages sit edge to edge and their green hills join into one landscape, while the small logo and the settings gear stay put at the top right of every page (the home page too) and the titles slide beneath them. On a phone, a tab tapped in the bottom menu slides in the same way from its side, and so do the pages the home page's links open (*Αναλυτικά ›*, *Ημερολόγιο ›*, *Όλες οι εργασίες ›*, `ui/PageLink.vue`): a page within the same tab, like the journal from the home page, comes in from the right, and the tab's own page (tapping Αρχική from the journal) from the left. Anything on the page that moves sideways itself (dates, months, years, scrolling rows and tables), text boxes and open dialogs keep their own gestures.
- **Drag to step dates**: every date, month, year and month of days can be dragged sideways with a finger. The value follows the finger and the next one (dragging left) or the previous one comes into view beside it; let go past a third of the width, or flick, and it moves on, otherwise it springs back. Where there is nothing more (no future dates, the last year) it only stretches a little. A value changed by an arrow, the calendar or the Today/Yesterday button slides in instead. Up-and-down still scrolls the page; a mouse doesn't drag.
- **Rows that scroll sideways** (task types, report tabs, many fields): the side with more to see fades out and has an arrow button; no scroll bars. The chosen button is always brought into view.
- **Colours** (details in [BRAND.md](BRAND.md#colours)): cream ground and ripe-olive buttons by day, night plum and olive-oil buttons by night; green for what grows (progress bars, income, shading) and for the hill at the top of every page, which holds the page title (and on phones the small logo and the settings gear at its right end) with its wavy edge in the space before the content; the title row is the same height everywhere, so the wave never moves between tabs. On a phone one wave spans the width; on a computer (768px and wider) it keeps its phone size and repeats across the width instead of stretching flat.
- **Icons**: [Lucide](https://lucide.dev) line icons (`ui/AppIcon.vue`, `ui/icons.ts`) in the text colour, so the app looks the same on every phone. Nuxt Icon's Vite plugin (`@nuxt/icon/vite`) bundles every icon the app uses into the build, so they work offline and never come from the internet. Icons Lucide lacks (the olive, the sack) are drawn in the same style in `src/assets/icons/` (prefix `mazono:`).
  - **Task types** keep the emoji they were saved with (database, backups, sync), and the app draws each as a line icon (`core/taskIcons.ts`, `ui/TaskIcon.vue`): in the task's colour on the task page and the journal, white on the selected chip, the text colour at night. An emoji without an icon is shown as it is. In Settings → Εργασίες the grower picks one of the ten icons from a grid.
  - Emoji stay only in the records board.
- **Entry forms as sheets**: the forms that add or change something (work at "/new" and "/entry/…", a production at "/oil/…", a cost, sale or income at "/money/…") slide up as a sheet over the page they were opened from (`ui/PageSheet.vue`, `ui/sheet.ts`). That page stays drawn above it, dimmed and out of reach, so it is plain that the form sits on top of the pages. A sheet has no hill and no logo (those belong to the main pages): its title row sits on the sheet's own ground, with a thin line under it, and stays at the top while the form scrolls. The form closes back to that page with the × at the top left (`ui/SheetClose.vue`: a round patch a shade off the sheet's ground, in a 48 px target), *Cancel*, a tap on the dimmed strip, or by dragging it down by its top; saving or deleting also goes back to it. A form opened directly (a link, a reload) sits over its own tab: the home page for work, Oil, Money. Its Save button stays at the bottom of the sheet. Pages don't swipe sideways while a sheet is open.
- **Menu**: on phones a bottom bar with Home, Oil, + (raised, in the middle), Money and Reports; the journal (History) is opened from the home page's week and latest work, Settings from its gear. Swiping moves between these four tabs. Things that move sideways themselves keep their own drags, except the Oil page's stock table (`swipe-through`): it scrolls first and, once at its end, the drag goes on to the page, since it sits in the middle of the screen. The stock table is also a little tighter on phones, so it usually fits without scrolling.
- **Computer and tablet** (768 px and wider): the bottom bar becomes a side menu with the logo, "Καταγραφή εργασίας", every page and Settings at the bottom; forms stay a 640 px column; from 1024 px Money, Oil and History put the summary or calendar on the left and the list on the right.
- Deleting work, a production, a move or a money entry is undone from the toast, not confirmed first (fast and forgiving). Work can be deleted from the Journal and from its edit form (opened from the home page too): «Διαγραφή εργασίας» is a quiet red link at the very end of the form, apart from Save; the form closes and a toast that stays 9 s (twice the usual) names what went, «Διαγράφηκε: Μάζεμα · Κάμπος · 14 δέντρα», with Αναίρεση. A question first only for what cannot be undone: deleting an account or a grove, removing a person, or a change that would leave oil missing.
- Store quantities in base units (kg, trees, units) and format them only for display.
- Every user-facing string goes through i18n, in every language file (English, Greek, Spanish, Italian, Portuguese, Turkish, French, Arabic).
- **Arabic is right to left** (v0.47): `dir="rtl"` on the page, CSS in logical properties (`margin-inline-start`, `inset-inline-end`, `text-align: start`), so the whole layout mirrors: the menu on the right on a computer, "previous" arrows on the right pointing right, toggles switched on to the left. Swipes follow: the next page and the next date come from the left (`ui/rtl.ts`). Charts and the price line keep running left to right, as numbers do. Digits stay 0-9 (Maghreb style, `-u-nu-latn`), and Arabic digits or invisible direction marks typed or pasted are still read. Words lean Tunisian where common: *غابة* for the grove, *شكارة* for a sack, *معلوم العصر* for the mill fee, *الموسم الفارط*, months as in Tunisia (فيفري).
- **Short labels where space is tight** (v0.50.1, checked on a 360 px phone in every language): buttons and tabs use the common short form of the language rather than letting the text spill out, e.g. *Autoconso ou don*, *Consumo o regalo*, *Tüketim, hediye*, *استهلاك أو هدية* for own use or gift; *+ Trituration* / *+ Molturación* for a new pressing; the Oil tabs have their own short key (`oil.extractionsTab`, Spanish *Moliendas*) and take the room their names need.
- **Other languages use the growers' own words** rather than translations of the Greek or English (December 2026, needs review by native growers): mill / pressing / yield / grove / mill's share in kind / own use are *almazara, molturación, rendimiento, olivar, maquila, autoconsumo* (es), *frantoio, molitura, resa, uliveto, trattenute in olio, autoconsumo* (it), *lagar, moenda, rendimento, olival, maquia, autoconsumo* (pt), *zeytinyağı fabrikası, sıkım, randıman, zeytinlik, sıkım ücreti, kendi tüketimi* (tr), *huilerie, trituration, rendement, oliveraie, retenues en huile, autoconsommation* (fr). Where "olive oil" is one word or the plain word in the trade (*azeite*, *zeytinyağı*, *aceite*, *olio*, *huile*) that is used. The farming year is the *campaña / annata / campanha / sezon / campagne*; money stays per calendar year. Unit names typed by the grower get plurals by that language's rules (`pluralOf`); Turkish keeps the singular after a number.
- Write for non-technical users: plain words, no jargon on the main screens, a default for every choice.
- Say **olive oil** (*ελαιόλαδο*), never just "oil" (*λάδι*), in every text the user reads, in English and Greek (other languages use the plain word of their trade, e.g. *aceite*, *azeite*, *zeytinyağı*). The one exception is the short menu label (**Λάδι** / **Oil**).
- **The same thing always has the same name** (settled one by one, December 2026; `src/i18n/locales.test.ts` checks every language fills in the same `{{names}}` as English, curly apostrophes outside Greek and no «kg» in Greek):

  | Thing | Greek | English | Notes |
  |---|---|---|---|
  | Olive oil before the mill's charges | **Παραχθέν ελαιόλαδο** | **Olive oil produced** | Just «Ελαιόλαδο» / "Olive oil" where only one kind appears (home box, This year box, in stock). Sentences keep the verb: «βγήκαν», «Βγάλατε» / "produced". Short «Παραχθέν» / "Produced" only where space is tight and olive oil is already named. |
  | Olive oil after the charges | **Καθαρό ελαιόλαδο** | **Net olive oil** | Short «Καθαρό» / "Net" where space is tight and olive oil is already named (Oil page summary, cards, table; This year box; Years table). «μετά τις κρατήσεις» only as an explanation. |
  | The olives | **Καρπός** in labels, **ελιές** in sentences | **Olives** | Never «ελιές» for trees: «24 δέντρα σε 3 μέρες». |
  | A visit to the mill | **Παραγωγή** | **Pressing** | Not extraction, production or mill visit in English. |
  | Olive oil kept or given | **Ιδία χρήση ή δώρο** | **Own use or gift** | The same on the button, the form and the stock line. |
  | One grove's .json file | **Εξαγωγή ελαιώνα σε αρχείο** · **Φόρτωση ελαιώνα από αρχείο** | **Save this grove to a file** · **Load a grove from a file** | Adds, never deletes. |
  | Going back to a server backup | **Επαναφορά** | **Restore** | Only this; it replaces everything. Archived fields and units come back with «Ξανά σε χρήση» / "Use again". |
  | The grove | **Ελαιώνας** (Όνομα ελαιώνα) | **Grove** (Grove name) | Never εκμετάλλευση / farm. |
  | A date in a form or table | **Ημερομηνία** (Ημ/νία if tight) | **Date** | «μέρα» for days of work. «έτος» and «χρονιά» are both fine in Greek. |
  | Whoever set up the server | **Διαχειριστής εγκατάστασης** | **Installation administrator** | Always in full; never ιδιοκτήτης / owner. |
  | A grove's administrator | **Διαχειριστής** (role), **διαχειριστής ελαιώνα** in sentences | **Administrator** / **grove administrator** | |
  | Kilos | **κιλά** | **kg** | |
- Code follows `@maninak/eslint-config`: `npm run lint` must report 0 problems (enforced in CI and by a pre-commit hook).
- Every record has a UUID `id`, a `farmId`, `updatedAt`, and is soft-deleted (`deletedAt`) so it can sync.
- Data can always be exported (JSON now, CSV later), so users are never locked in.

**Multi-user and multi-farm**: one installation serves many farms (tenants), each with its own users. Every table carries a farm id, and the server will enforce it on every request. When several people log offline, sync resolves conflicts per record: the last edit wins, and an edit history keeps anything from being lost silently.

**Hosting**: one Docker image (amd64 + arm64), configured by environment variables, with data in a mounted volume. There are two documented setups:

- **VPS, public**: Caddy provides automatic HTTPS. Sign-up is invite-only by default, with login rate limiting (from v0.5).
- **Home lab, private**: no ports open to the internet; reach it over Tailscale, using `tailscale serve` for an HTTPS address.

Both need HTTPS, because browsers only allow offline mode and "install app" over HTTPS. Target footprint: under 256 MB RAM when idle.

### Server and sync — v0.5a

- **Server**: Node 22 + Fastify (`app/server`), data in one SQLite file (Node's built-in `node:sqlite`, so no native packages) in `/data`, with a daily `VACUUM INTO` copy kept for 14 days. The same container serves the web app. Node runs the TypeScript directly (type stripping), so there is no server build step.
- **Accounts**: the first account is the **installation owner** and administrator of the groves it creates. Passwords are hashed with scrypt; at least 8 characters, and not easy to guess (`core/passwords.ts`: a built-in list, a common word with only numbers or signs added, the username, repeats and runs; checked in the app and on the server). Usernames are 2–40 letters or digits, not case-sensitive. Ten wrong passwords for the same name from the same address, or thirty for the same name from anywhere, block sign-in for 15 minutes. **Forgot your password?** on the sign-in screen tells users to ask their grove's administrator for a new temporary password, and shows the installation owner (whom nobody else can reset) the command to run where Mazono runs, `docker compose exec mazono reset-owner`, with a copy button. It prints the owner's username and a one-time reset code (kept hashed, 15 minutes, five wrong tries, `server/ownerReset.ts`); with it the owner chooses a new password, every device is signed out and this one signed in. Changing your own password signs out your other devices (the form says so).
- **Setup code**: a new server has no accounts, so whoever gets there first becomes the installation owner. From your own network no code is needed (v0.54): the visitor's address is a home-network, Tailscale or this computer's address *and* the address typed in the browser is one too, or a local name (raspberrypi, nas.local, *.ts.net) (`isOwnNetwork`; behind Caddy the visitor's address comes from X-Forwarded-For). From anywhere else, such as a public domain, creating it needs a one-time code (`server/setup.ts`) printed in the server's log with `http://<server-ip>:<MAZONO_PORT>` (or `MAZONO_URL`). It is kept in the database until used, so it stays the same across restarts; the log also notes the address the setup page was opened at. Ten wrong codes from one address block it for 15 minutes. The setup screen shows the code box only when the server says it is needed. Tailscale Funnel would make internet visitors look local: the README says not to use it before setup.
- **Sessions**: a random token in an `HttpOnly`, `SameSite=Lax` cookie (`Secure` over HTTPS), valid for 90 days after the last use. Sign-in forms carry `autocomplete` hints so phones and browsers can remember the password. Signing out removes the farm's data from that device (it stays on the server) and warns first about changes not sent yet. Settings → Account lists the devices signed in to the account (browser and system, last use) and can sign any other one out.
- **Browser rules**: every response carries a Content-Security-Policy (only the app's own scripts and calls; inline styles and data: images allowed), `X-Frame-Options: DENY`, `nosniff`, a Permissions-Policy, and over HTTPS only, HSTS (one year). Plain http on a home network keeps working.
- **Sync** (`src/sync/engine.ts`): every local write marks the row "not yet sent" (`_dirty`, set by Dexie hooks; rows written by the sync itself are not marked). A sync sends those rows (all rows the first time a farm syncs on a device), then receives every row changed on the server since the device's last sequence number. Each row keeps the newer version (`updatedAt`). The server stores each row as JSON with an increasing sequence number, refuses a change older than what it has (and sends its version back), and corrects a phone clock that is more than a minute off by the difference between the phone's and its own time.
- **When**: 1.5 s after a change, every minute, when the phone comes back online and when the app is opened again. A signed-in phone opens and works without signal.
- **Signing in on a new device**: a loading screen stays until the account's data has arrived (with "try again" if it fails); the first-time setup is never shown then, so nobody starts an empty grove by mistake. Every device syncs all the groves of the account; when the app opens, an empty open grove gives way to one that has data. Settings → Account lists the groves when there is more than one, to open another or remove an empty one (refused by the server for a grove with data).
- **Without a server** (e.g. `npm run preview`, or v0.4 deployments) the app works on its own as before.

### People and permissions — v0.5b

- **Roles**: in each grove a person is an **administrator** (sees and changes everything, manages people) or a **user** with a level per area: *no*, *see* or *change*. Areas: **Work** (the task form and the Journal), **Oil**, **Money**, **Reports** (see only) and **Settings**. Ready-made sets: **Worker** (changes work, nothing else), **Family** (changes work and oil, sees money, reports and settings), **Accountant** (sees oil, money and reports, changes nothing). The rules live in `src/core/access.ts`, shared by the app and the server.
- **The server enforces them**: a sync only sends the tables a person may see (`readableTables`), so data they may not see never reaches their phone, and it refuses changes to tables they may not change (`writableTables`) by sending its own version back. The app hides pages and buttons to match, removes tables that are no longer allowed, and reloads the grove when someone's access changes.
- **Adding someone** (Settings → People, administrators only): a username and a **temporary password**, typed by the administrator or suggested (two Greeklish words and a number, e.g. `elia-ladi-27`). The screen then shows what to hand over. At the first sign-in they must choose their own password before anything syncs. An administrator can give a new temporary password later (this signs them out everywhere), change their access, or remove them from the grove; what they logged stays.
- **Safety**: the installation owner always stays an administrator, and a grove always keeps at least one administrator. Only the owner can add a person who already has an account in another grove (they keep their own password), and only the owner can create someone who **starts their own grove** as its administrator. A person can be in several groves.
- **Removing someone** from their last grove deletes their account, so the username is free again; what they logged keeps their name.
- **Hardening**: forwarded addresses and https are believed only from proxies on this computer or a private network (`TRUST_PROXY` overrides); any change (`/api`, not GET) whose browser Origin is another address is refused (`403 origin`); expired sessions are deleted when a new one starts. **Plain http stays supported** (own network, or a VPN such as Tailscale): opened over http from another computer, the sign-in screen and the home page show a dismissible note (`ui/HttpWarning.vue`): unencrypted, the risks on shared Wi‑Fi, that it is fine on your own network or through a VPN, what needs https, and the two easy routes (`tailscale serve`, the Caddy front with a domain). «Κατάλαβα, να μην εμφανιστεί ξανά» hides it on that device.
- **Passkeys** (Settings → Λογαριασμός → Κλειδιά πρόσβασης): sign in with the phone's fingerprint, face or screen lock instead of typing the password (`server/passkeys.ts`, @simplewebauthn). Only for signing in; an open app never asks. The sign-in screen shows «Σύνδεση με κλειδί πρόσβασης» under the form (the phone offers its passkeys for this address, so no username is typed). A passkey belongs to the address the app is opened at: it needs HTTPS (or localhost) and the browser's Origin must match the host; the password always keeps working. A new temporary password (from an administrator or the owner) and the owner's reset remove that account's passkeys, so a lost phone keeps no way in. Adding and removing one show in Security. No other second factors: a self-hosted server should not face the open internet.
- **Releases and updates** (v0.56): installing needs only `docker-compose.yml` from the latest GitHub release; it runs the published image `ghcr.io/amaninakis/mazono` (amd64 and arm64). Merges to main publish `:edge`; a release is made by hand (Actions → Release, stage alpha/beta/stable in its name) and publishes `:<version>`, `:<major.minor>` and `:latest`. Once a day the server asks GitHub for the latest release (`server/updates.ts`, off with `MAZONO_UPDATE_CHECK=off`); when it is newer, the installation owner, and only they, sees **UpdateNotice** on Home (dismissable until the next release) and in Settings: the new version, what they have, `docker compose pull && docker compose up -d` with a copy button, **Τι άλλαξε** (the release page) and **Πώς ενημερώνω** (README → Updating).
- **Harvest days** are counted the same everywhere (home page, This year report, records board): every day with a harvest entry, whether or not sacks were written that day. Picking and sacking are both the harvest, so averages per day (sacks, trees) divide by all those days. The This year report's «Μέρες μαζέματος» tile shows both under the number: «17 δέντρα τη μέρα» and, in the grove's collecting unit (or the unit used most that year), «13 τσουβάλια τη μέρα».
- **Online demo** (v0.57, GitHub Pages): the same app built with `MAZONO_DEMO=1` and `MAZONO_BASE=/mazono/` (vite.config.ts). It never looks for a server; an empty browser gets the example grove (`core/demo.ts`, made from the `demo` texts in the app's language): four fields, three years of pruning, fertiliser, weeding, olive fly spraying and harvest days in sacks and half sacks, pressings at two mills, sales, olive oil for the home, expenses and a subsidy. Whatever the day, this year's harvest ended yesterday 9 trees short of done: three fields finished and the last one with fewer trees left than a usual day's. So the «Τι κάνατε σήμερα;» form opens on the harvest, that field and those 9 trees, and saving it as it is plays the end-of-harvest celebration. For that, the farming year starts about nine months before today (`seasonStartMonth`) and the harvest is a task of the current month. A bar across the top (`DemoBar.vue`; beside the side menu on a computer) says it is made-up data, with «Επαναφορά παραδείγματος» / "Reset example data" (wipes the browser's copy and loads the example again, in the language now chosen), «Σβήσιμο παραδείγματος» / "Clear example data" (v0.64: after a short confirmation, wipes it and opens the first-start setup for an empty grove of the visitor's own; it stays that way across visits until Reset, and the bar then reads «Δοκιμή, μόνο σε αυτή τη συσκευή» without the Clear button) and a link to install. On a phone the bar takes two rows and the buttons their short names («Επαναφορά», «Σβήσιμο»); the full names stay their accessible names. The two buttons are a pair: the same noun, opposite verbs, so it is clear which one removes the example. `404.html` is a copy of the app so links to any page work. Published by the Release workflow, or alone by Actions → Demo.
- **Server backups** (Settings → Λογαριασμοί και αντίγραφα, installation owner only): the 14 daily copies with their time and size, **Download a backup now** (a copy made that moment) and Download for each, to keep one elsewhere. **Restore** (from the list or from a file) replaces every grove and account with the backup, after a modal listing what happens and asking to type «επαναφορά»; the server first keeps `mazono-before-restore-<time>.db` (never removed by the daily clean-up). Rows are copied column by column, so older backups restore too (`server/restore.ts`). Everyone is signed out, and the data **generation** changes: a phone that saw another one drops what it holds (also unsent changes) and loads the restored data, instead of sending newer records back. `docker compose exec mazono restore-backup` does the same on the server (lists backups; `<name> --yes` restores). A restore shows in Security.
- **Security** (Settings → Ασφάλεια, installation owner only): a list of what concerns every account (`server/security.ts`, kept 180 days): a sign-in from a kind of device (browser and system) the account never used, passwords changed or given anew (and by whom), the owner's reset with a code, an account blocked after wrong passwords, a failed daily backup and a disk with less than 1 GB or 5% free (each at most once a day). Anything new puts a dot on Settings (header and computer menu) and on the Security row; opening the list clears it. Important ones (blocked, owner reset, backup failed, disk low) also show a note at the top of the home page until seen. **Phone notifications** (optional, per device, card under the list): «Ενεργοποίηση σε αυτή τη συσκευή» subscribes with Web Push (the server makes its own key pair on first use; no outside service to set up, `server/push.ts`, `public/push-sw.js`); every new event is then also sent to the owner's subscribed phones, and tapping one opens Security. The server has no translations, so each phone sends its own texts (in its language, with {{name}} and the like) when it subscribes or opens Security. The card lists every device of the owner with notifications on (this one marked, each removable), and «Δοκιμή» sends a test to all of them and says, device by device, whether the push service took it (and if not, its answer, or that the server could not reach it), with a hint for computers: the browser must be running and allowed to notify by the computer itself (Windows/Mac notification settings, Do Not Disturb). On iPhone/iPad they need the app on the home screen; where the browser cannot take them the card says so, and the list and dot work regardless.
- **Accounts on this server** (Settings → Λογαριασμοί και αντίγραφα, installation owner only): every account with when it was last active, whether it waits for a new password or for its own grove, and its groves (role and number of people; the grove's name only if the owner is in it — the owner does not see other people's data). The owner can give anyone a new temporary password, or delete an account: groves nobody else uses go with it (confirmed by typing the username); an account that is the only administrator of a grove others use is kept until someone else becomes administrator.
- **Who logged it**: the server stamps `createdBy` on new work, mill, stock and money records; the Journal shows "Logged by …" for entries made by someone else.

## Core concepts

The **farming year** (called "season" in the code, *χρονιά* in Greek) is the backbone. It holds all the work that leads to one harvest: it starts with the spring work on **1 March** and ends on the last day of February, so a harvest and mill visits that run into January or February still count for that year's crop. It is named by the year it starts in ("2026"). The start month can be changed in Settings. Field work, mill production and oil stock belong to a farming year; **money is always per calendar year** (1 Jan – 31 Dec), as taxes are. Until v0.4 the year started in October and was labelled "2025–26"; existing farms were moved to March by a database upgrade (v5).

| Entity | Key fields | Status |
| --- | --- | --- |
| Farm | name; settings: season start, yield format, number style, date order, currency, weight unit (kg / lb), tax %, … | v0.1 (formats, currency, weight v0.46–0.49) |
| Field | name, trees, notes, archived | v0.1 |
| Unit | name, approx. kg (optional, always stored in kilos), default flag. Ready-made in every language (v0.50, from what growers use in each country): sack, half sack, crate, pallet bin, big bag, basket (espuerta, قفة), bucket, trailer (olives taken loose); offered in setup and, those a grove lacks, as one-tap chips in Settings → Units. **Half units** (v0.55, `halfOf`): a half sack linked to the sack counts as ½ sack everywhere: totals, yields, unit weights (a pressing of 4 sacks and 3 half sacks is 5½ sacks, so mixed pressings teach both weights), splitting a pressing between harvest days. Totals are shown in the grove's default unit of the two (default half sack: 2 sacks and 1 half sack show as 5 half sacks); each day's entry stays as typed. Setup links the ready-made half sack to the sack, with a line saying to use it only for half sacks filled on purpose and +½ for a sack filled halfway; Settings → Units has «Είναι το μισό άλλης μονάδας;» on each unit and offers a one-tap link to groves that have both unlinked. A half unit's stepper has no +½ (`core/unitFamilies.ts`) | v0.1 |
| Task type | name, colour, icon, input kind (harvest / trees / quantity / done), active months | v0.1 |
| Task entry | date, field, task type, trees?, unit quantities?, product + amount?, field finished, workers/hours?, notes | v0.1 |
| Extraction | date, mill, receipt no., olives kg, oil kg, acidity % | v0.2 |
| Allocation | harvest entry, extraction, units assigned | v0.2 |
| Charge | extraction, charge type, kg (or % applied) | v0.2 |
| Stock movement | date, vintage, location, kg (+ in / − out), reason (extraction, sale, transfer, own use) | v0.2 |
| Transaction | date, type (expense / sale / other income), counterparty, category, amount (grove's currency), kg and price per kg for sales, vintage | v0.3 |
| User, membership | username, password hash, must-change flag; per grove: role (administrator / user) and a level per area (none / see / change) | v0.5b |

Trees remaining in a field for a task = trees in the field − trees logged for that task type in the current season. All task types that record a harvest count together (a tree harvested under one harvest task is not left for another), and share "field finished"; other tasks such as pruning or spraying count on their own. A field also counts as finished when an entry marks it "field finished", because not every tree is harvested every year.

**Field order.** Fields appear everywhere in the order set in Settings → Fields ("Change order": up and down arrows, saved at once; the setup asks for fields in the order they are usually worked). With "Order from your work" on, the new task page instead puts the fields of each task in the order they were first worked in earlier farming years: each field's place on the scale of all fields (0 first, 1 last), averaged over the years with last year counting fully, the year before half, and so on; fields without history keep their own place; this year never counts, so the list stays put during the work (`core/fieldOrder.ts`). Turning it off brings back the user's own order. Either way the unfinished field worked most recently is chosen first and finished fields go last.

**Field yield and tree yield.** When not all trees of a field are harvested, the two per-tree figures differ:

| Figure | Calculation | Example: field of 30 trees, 20 harvested, 30 sacks |
| --- | --- | --- |
| Tree yield | output ÷ trees harvested | 1.5 sacks per harvested tree |
| Field yield | output ÷ all trees in the field | 1.0 sack per tree |

Tree yield shows how productive the bearing trees were. Field yield shows what the whole field produced, and is the figure for comparing fields and seasons (alternate bearing). Farm yield = total output ÷ trees in all fields. Both are calculated in `harvestYields()` in `app/src/core/progress.ts`.

**Trees worked is optional.** If the user never enters it, the app still works: field and farm yield use the field's tree count, tree yield shows "–", and trees left cannot be counted, so the field is closed with "Field finished" (planned: the app offers it at the end of the harvest).

Users join farms through a membership with a role; one person can belong to several farms. Harvest entries link to extractions through an **allocation** record, so one day's harvest can feed several mill batches.

## Home page — v0.29

The first tab ("/", **Αρχική** / **Home**): the season at a glance, so the grower sees the work adding up (logic in `core/home.ts`, page in `screens/HomePage.vue`).

- **Top**: a short greeting is the page's title on the hill, like every page's title, with the logo and the settings gear at the right: "Καλημέρα!" until noon, "Καλησπέρα!" after (Good morning / afternoon / evening). The person's name is added ("Καλημέρα, Νίκο!"): the name they gave in setup or Settings → Account (**Your name**, optional; the first word is used), or else their username when it is a plain word. A Greek first name is put in the form used when calling someone (Ανδρέας → Ανδρέα, Γιάννης → Γιάννη, Νίκος → Νίκο, Αλέξανδρος → Αλέξανδρε; `core/greeting.ts`); other languages use the name as it is. With a server the name belongs to the account, so all their phones greet them the same way; without one it stays on the phone. If the greeting does not fit, the logo keeps only its icon, then the title gets a little smaller; only if it still does not fit is the name left out, never cut short with "…". Outside the harvest the date is shown below it (in the harvest it is left out to save room).
- **The season card** changes with the time of year (each task type's active months):
  - in the harvest: a ring of trees harvested out of the farm's trees, fields finished, and the field to carry on in with its trees left;
  - one other task in season: a ring for a task counted in trees, or a checklist of fields for a task that is only done (summer weed whacking);
  - several tasks in season (spring): a small ring each in "Εργασίες εποχής";
  - outside the harvest, when it is less than 20 weeks away, a countdown card on top ("in about 11 weeks", from the day last year's harvest started).
- **Two figures**: in the harvest the olives and the olive oil (**Ελαιόλαδο**), each with the estimate for the olives not taken to the mill yet, as in This year's report (`oliveEstimate`, `oilEstimate`): "≈ 3.000 kg · 1.000 weighed + ≈ 2.000 estimated" and "≈ 630 kg · 210 made + ≈ 420 estimated" (all the oil the mill made; Settings → Olive oil → "Home page: olive oil after charges" shows instead what is left after the mill's charges in oil, titled **Καθαρό ελαιόλαδο**: "≈ 561 kg · 187 delivered + ≈ 374 estimated"). With nothing weighed yet and no unit weight known, the olives show the units picked; with no yield to go by yet, the oil says the estimate comes after the first production; with nothing waiting, the oil shows the yield; the rest of the year the oil in stock (in how many places, which years) and the oil sold this calendar year (kg, with € and €/kg for those who may see money).
- The two figure boxes are centred (name, figure, line under it), and kilos are written «κιλά» in Greek, also in "/κιλό" prices («kg» in English).
- **Αναλυτικά ›** (*Details*) opens Reports on This year, for those who may see oil and reports. It sits at the right of the ring card's top line, which has room for it, so it costs no height; the rest of the card still opens the task form. When there is no ring card (a field checklist, several small rings, nothing in season), it is **Περισσότερες πληροφορίες ›** in a row of its own above the two figures.
- **This week**: Monday to Sunday with a dot per kind of work done; a day opens it in the journal. Dragged sideways with a finger it moves a week at a time to earlier weeks (following the finger, as dates and months do), never ahead of this week; away from this week the title shows which week ("Προηγούμενη εβδομάδα", "9–15 Νοε") and a **Σήμερα** button comes back. **Ημερολόγιο ›** opens the journal.
- **Latest**: the last four entries and productions, each opening its form; **Όλες οι εργασίες ›** opens the journal.
- **Computer** (1024 px and wider): the greeting is the title on the hill; the season, figures and latest work on the left, this month's calendar on the right.
- Each part shows only to those who may see it.

## Confirming success — v0.53

Saving should feel done, not just say so, and the feedback grows with how rare the moment is: the more often something happens, the less it moves (`ui/moments.ts`, styles under "Confirming success").

- **Every save of work** (many times a day in the harvest): the Save button gives a quick press-and-pulse, turns green with "✓ Αποθηκεύτηκε" for a second, and a short ripple spreads from it; about 0.3 s, inside the 0.4 s that still feels instant. A 20 ms vibration on Android (iPhones don't allow it). The form then closes (v0.59), after 0.65 s, or 0.9 s when a field's chip bursts, and goes back to where it was opened; the next entry is one tap away. Once it has closed, the home page's ring and figures count up to the new values where the person can see them (`ui/easedNumber.ts`; held while the form covers the page).
- **A field finished** (a few times a year): the same pulse, the field's chip turns green with a burst around it, a longer vibration, and the message says so: "Μπράβο! Το χωράφι Λάκκος τελείωσε · 3 από 5 χωράφια τελείωσαν". On the home page "fields finished" pops as it counts.
- **The harvest finished** (once a year, the one real celebration): the form closes by itself onto the home page, and everything below starts only once the form has fully gone (slid down, or shrunk back into its button on a computer; `sheetOnScreen` in `ui/sheet.ts`), so none of it plays behind the form; the ring fills to 100% and glows once, and a green card wipes in: "Το μάζεμα τελείωσε!", the trees, fields and days of work (`harvestDays`), "Καλή σοδειά!" and **Δείτε τη χρονιά ›** to Reports. The card stays on the home page for the rest of the harvest months.
- Icons change instantly, as before (a blur crossfade was tried in the mockups and not kept).
- **Less motion**: with "reduce motion" on in the phone, every one of these becomes a short fade (no pulse, ripple, burst, glow or wipe), and the figures change at once. The vibration stays.
- Mockups: the "Mazono · confirming success" design canvas.

## Motion — v0.62

One way of moving on the phone and the computer (`ui/motion.ts`): whatever travels to a new place starts fast and lands softly (`cubic-bezier(0.2, 0.8, 0.2, 1)`, the curve of sheets and of the phone's page slide; a spring and a small overshoot were tried in the "Mazono: motion" mockup and not kept). The direction follows the layout: sideways on the phone, whose menu runs along the bottom; up and down on the computer, whose menu is a column on the side. Only movement and fading, nothing longer than about a third of a second, and nothing that makes you wait before the next tap.

- **Settings grows from the gear** (rare, so it may move most): a circle opens from the gear in the title row (phone) or in the side menu (computer) and shrinks back into it when you leave Settings (`ui/settingsTransition.ts`, the browser's page transition, animated from script after checking the browser has it; otherwise the page just opens). Moving between sections is not this.
- **Forms (sheets) on a computer grow from what opened them** (`ui/formMotion.ts`): a new task from «Καταγραφή εργασίας», a pressing from «+ Νέα παραγωγή», a cost from «− Έξοδο», an entry from its row… The form appears through a circle from the middle of that button or row (0.3 s, shorter than Settings because forms open many times a day) and shrinks back into it when it closes or is saved, if it is still on screen; otherwise, and for a form opened from a link or a reload, it slides as on a phone. Mockup: "Mazono: new task button motion".
- **Forms on a phone slide up and down as before.** The + gives as it is pressed and a ring spreads from it the moment it is touched, while the finger is still down, so the feedback shows before the form covers it and the form never waits for it.
- **Highlights travel** (`ui/slidingMark.ts`, `v-sliding-mark`): the chosen tab of Money (Όλα / Έσοδα / Έξοδα) and Oil (Παραγωγές / Χωράφια / Απόθεμα), and on a computer the side menu's and the settings list's highlight, move to the new choice instead of jumping. The mark is placed from where the item really is, so it mirrors in Arabic by itself.
- **Pages on a computer** fade in rising 8 px (0.19 s); on the phone they still slide in from their side. Settings stays one page while its sections change (`pageKey`): on a computer the list stays and the section fades in rising; on a phone a section slides in from the end and the list back from the start.
- **Hover and press**: with a mouse, buttons, chips, tabs, settings rows and the side menu answer the pointer; a pressed button, chip or icon gives a little (97%).
- **Less motion**: everything just changes (no circle, slide, rise or press), as for the success moments.

## Task page — v0.1


The trees box starts with the trees of a usual day of that work: the average trees per work day for the task (tasks counted together count together, and a day's fields add up), from this farming year's days, or all earlier years' before the first one, and 0 with no days at all. It is never more than the trees still left in the chosen field (if the field has a tree count). It follows the field, task and date until the user changes the number. A × button beside the box (shown above 0) sets it to 0 without opening the keyboard.
Opened from the raised **+** in the middle of the phone's bottom bar ("Καταγραφή εργασίας" under the logo on a computer), at "/new" (an entry being changed at "/entry/…"), as a sheet over the page it was opened from (see *Entry forms as sheets*); after changing an entry from the journal it goes back to that entry's day. Everything for one entry sits on a single scrollable page with a sticky **Save** button.

**Shared top area**

- Task type chips: Harvest · Pruning · Fertilizer · Weed whacking · + New. The default is the task active this month (from each type's active months). When several overlap, the one logged most recently wins.
- Date: today by default. One smart button on the left, highlighted, with the label (ΗΜΕΡΑ / DATE) centred over it, and ‹ date › (with a date picker) on the right, level with the button. The label and the button are centred on each other whichever is wider, so this holds in any language; the Greek label is the short "Ημέρα" so the row fits on one line. On today the button says "Yesterday", on any other day "Today" (back to today in one tap). The button is as wide as the longer of its two words and as tall as the date box, so nothing moves when it changes. On a typical phone (393 px, the phone's own font) it all fits on one line with every target 48 px: the date box is as wide as its date where `field-sizing` is supported. Smaller phones wrap it to two lines.
- Field picker: unfinished fields come first and show "12 of 22 left". The default is the field worked most recently that still has trees left. Finished fields are greyed out but still selectable.

**Input kinds**

| Kind | Used by | Inputs |
| --- | --- | --- |
| harvest | Harvest | trees, plus one row per unit (mix units; whole steps with a separate +½ button) |
| trees | Pruning | trees |
| quantity | Fertilizer | product (autocomplete), amount, unit (kg / bags / L), optional trees |
| done | Weed whacking | only "field finished" |

The trees counter cannot go above the trees left in the field. Reaching the last tree switches "field finished" on automatically (and off again if the number goes back down, unless the user set the switch by hand). The other way round, in a harvest: ticking "field finished" by hand fills in all the trees still left when fewer were entered (usually the day's average, not counted), with a note under the trees saying what it was and an Undo (`treesToFinish`); unticking puts the number back, and lowering it is how skipped trees are recorded. The "field finished" switch sits right under the trees, before the quantities.

Units have a name ("1 τσουβάλι"); the plural for amounts above one ("8,5 τσουβάλια") is made from it, so nobody is asked for it (`pluralOf` in `core/units.ts`): Greek names follow the endings of Greek nouns and adjectives word by word up to a joining word ("Μισό τσουβάλι" → "Μισά τσουβάλια", "Κάσα με λαβές" → "Κάσες με λαβές"), names in Latin letters get an English plural on the last word. A plural saved with an older unit is kept until the unit is renamed. A unit no work or pressing uses can be deleted (with undo); a used one can only be archived.

Every kind also has a "field finished" toggle and notes. Workers and hours appear only with the Labour module on. Users can create their own task types (spraying, irrigation, tilling…) by choosing one of these four kinds; no new code is needed.

After saving, a confirmation shows units per tree for the day, and for the season so far in that field both the tree yield and the field yield (when they differ), with **Undo**. The form then closes; opened again, it starts on the same date and the task last logged, so logging the next field is quick. Once every field's harvest is finished, the harvest is no longer the task offered first (`defaultTaskTypeId`'s `done`), but it stays one tap away: for olives from the nets or the ground after the trees are done, a day logged late, or a field added. Chosen on a finished field, a note says «Όλα τα δέντρα μαζεύτηκαν. Γράψτε μόνο τον καρπό, π.χ. από τα δίχτυα ή όσες ελιές πέσανε.» and the trees stay 0.

### Where the app opens

An installed app always starts at its home address, also after the phone closed it in the background. So when it opens at "/", the first page is chosen once from today's state (`core/landing.ts`), skipping pages the person may not use:

1. a new production being entered (unsaved draft): back to that form, values restored;
2. a new task being entered (unsaved draft): the task form;
3. work already entered for today, or the harvest finished in every field this farming year: the home page;
4. otherwise: the task form.

A form the app opens on slides up over the home page.

Someone who may not enter work always opens on the home page.

Opening a link to another page is left alone.

## Journal and calendar — v0.1

- Below the header, **‹ year ›** with its own arrows and the twelve **months as chips** in a row that scrolls sideways (like the task chips). A dot marks months with work or a mill visit; months after today can't be chosen (`core/months.ts`, `ui/MonthStrip.vue`). Swiping the year or the days moves a year or a month.
- A month calendar with one coloured dot per task type done that day (up to 3, then "+"). Each task type also has an icon, so colour is never the only signal. **Today** is marked with the word "σήμερα" under its number, so it is never mistaken for the chosen day (the box).
- Previous / next day navigation, and a list of that day's entries: tap to edit, delete with undo. Away from today, a **Σήμερα** button at the end of the day row goes back.
- Planned: extraction days get their own marker; filter by task or field; a whole-season log view.

## Oil extraction — v0.2

One form per mill visit, in four blocks. Results update live as numbers are typed.

1. **Basics**: date, mill (remembered), receipt number, olives kg, oil kg → **yield 1/4.3** (olives ÷ oil), or as a % if set in Settings. Acidity is optional.
2. **Charges in oil** (collapsed by default): mill fee, bug spraying, VAT, plus "+ Add charge". Each shows its % of the oil extracted. Default % per charge comes from Settings and can be corrected to the mill's exact kg. **Net oil = oil extracted − all charges.**
3. **Where the oil went**: by default all net oil is "stored at mill". It can be split between locations (e.g. home and mill), creating stock movements tagged with the season.
4. **Which harvest days went into this batch**: a multiselect list of harvest entries not yet fully allocated, newest first ("18 Nov · Monastiri · 7 sacks"). Entries since the previous extraction are pre-ticked. An entry can be split, e.g. 4 of 7 sacks to this batch, with the rest left for the next one.

**How oil is allocated to fields**

Each harvest entry gets a share of the batch's oil in proportion to its estimated olive weight:

```
oil_i = oil_batch × Σ_u (n_iu × w_u) / Σ_j Σ_u (n_ju × w_u)
```

Here n is the number of units of type u in entry i, and w is that unit's weight. With a single unit type the weights cancel out, so it is a plain split by sacks. Per-field oil figures are estimates and are shown with "≈".

**Unit weights** are optional. The app works them out from extractions (olives kg ÷ units): first from batches with a single unit type, then for mixed batches as data grows. A user-entered weight is used until there is enough data. *(v0.2 learns from single-unit batches; in a mixed batch a unit with no known weight counts as the average of the known ones.)*

**How v0.2 implements it**

- Charges are always visible, one row per charge type, each with its % of the oil. A charge with a usual % in Settings is filled in from the oil kg until the user types a value.
- The first storage place (by default "At the mill") gets the rest of the net oil; the others are typed in.
- Harvest days are pre-ticked when they are from the same season, on or before the extraction date and on or after the previous extraction, plus leftovers of days already partly milled. "Part" sets how many units of a day went into this batch.
- An extraction is one record holding its charges, storage and allocations (`Extraction` in `app/src/core/types.ts`). Stock is never stored as a number: it is calculated from extractions (oil in) and stock movements (transfers, own use; sales in v0.3) in `stockLevels()`.
- After saving: yield, net oil, kg of olives per unit (single unit type) and kg of oil per tree.
- The Oil page opens with **+ New production** (the production form slides up over it) and the season year (« 2026 ») side by side below the header, then a short **summary** of the season: olive oil, olives (Καρπός) and yield, with one line under it for the mill's charges (kg and %) and the net oil delivered. On a phone the rest is split into three **tabs** (Παραγωγές N · Χωράφια N · Απόθεμα), so the page stays short however many productions and fields there are; the open tab is kept while you edit a production and come back. Each production is a card: date · mill, then "Καρπός 985 → Ελαιόλαδο 187,2 kg · 1/5,3", then a smaller line with charges, net and acidity; tap it to change it. Χωράφια shows the estimated oil per field (≈) as bars with kg per tree; Απόθεμα is the stock table. Above the tabs, so they are always at hand, sit three outlined buttons like the Money page's add buttons: Μεταφορά · Ιδία χρήση · Πώληση (with the green drop; the same sale form as on the Money page, closing back to the Oil page). On a computer they sit under the summary. The summary's figures are centred. On a computer (≥1024px) there are no tabs: the summary is four tiles (adding net), the productions are a table on the left (day, mill, olives, oil, yield, charges, net, acidity; click a row to change it) with oil per field right under it, and the stock on the right.

## Season overview and oil stock — v0.2

- **Extractions this season**: one row per mill visit (date, olives, oil, yield, charges with %, net, acidity, stored) with a totals row and a season selector.
- **Oil stock**: rows = vintage (season), columns = location, cells = kg on hand. Tap a cell to see its movements.
- Stock actions besides sales: **transfer** (e.g. mill → home) and **own use / gift**.
- **Oil can never quietly go missing**: a sale, transfer or own use cannot take more than is on hand (the amount on hand is shown to the gram). Editing or deleting a production, or deleting a transfer, that would leave less oil than was already sold or moved out asks first ("Oil would be missing", with place, season and kg; *Save / Delete anyway* or *Cancel*), via `newShortfalls()`. A place that is short anyway shows in red with the exact amount (e.g. −0,02, never "−0") and the Oil page lists it with how to fix it. An existing sale can be saved again with the same or fewer kg. *(0.6.2)*

## Costs, sales and income — v0.3

| Entry | Fields | Behaviour |
| --- | --- | --- |
| Expense | date, business name (autocomplete), amount, category, invoice no.?, receipt photo? | Category is remembered per business. Expenses are not linked to fields. |
| Oil sale | date, buyer, any two of kg, price per kg and total (the third is worked out), optional fee (% or €), vintage + location sold from | Deducts from that stock; warns if stock would go negative. Default = oldest vintage at the mill. The fee is remembered per buyer. **Two of three** (v0.58, `checkSale`): the boxes go kilos, price, total; the one left empty is worked out, shown tinted with how («120,00 € ÷ 16 κιλά»), and follows the other two until typed in. A tin sold for a round sum keeps that sum exactly (the price is saved unrounded). Three typed must agree within half a cent a kilo; if not, the boxes turn red, «17 κιλά × 7,50 € κάνουν 127,50 €, όχι 120,00 €. Τι να αλλάξει;» offers one tap to fix the price, the total or the kilos, and Save is greyed and explains instead of saving. Emptying a box hands it back to the app. A saved sale reopens with its kilos and total, the price worked out. |
| Other income | date, source, amount, category (subsidy, VAT refund, other) | Autocomplete like expenses. |

Totals per **calendar year**: income, expenses, net result, and the value of remaining stock, **place by place**: each place's kg × the price of its own last sale (oil sold at the mill goes for less than oil sold from home). A store with no sale yet takes the last price from another store (not the mill), and failing that the latest price of all; each line says which (`stockValueByPlace()`). The user chooses which places' oil counts for that value (e.g. only the oil at the mill). Farming years are used only for field work, mill production and oil stock. An optional tax estimate % shows an after-tax figure.

**How v0.3 implements it**

- One `Transaction` record per expense, oil sale or other income, and `Category` records for expense and income categories (built-in ones are translated; users can rename, add and archive).
- An oil sale can record the oil's acidity (optional); a new sale starts with the previous sale's acidity.
- An oil sale stores its kg, € per kg, season (vintage) and place; `stockLevels()` subtracts it, so stock and money cannot disagree. The kg cannot exceed what that season's oil has in that place.
- **Oil not recorded in the app** (e.g. sold before the user started): a sale can come from a season with no extractions in the app. It counts as income but does not reduce stock, and is marked "not from recorded stock". As soon as that season's extractions are entered, the sale is deducted from that season's stock automatically (`isUntrackedSale()` / `trackedVintages()`), so entering past data later never double-counts.
- The category last used with a business is filled in when the business is typed again (`categoryForParty()`).
- **Sale fee** (optional, e.g. a mill's 1% transaction fee): entered as % of kg × price or as an amount in the grove's currency. The sale's `amount` is the money received (after the fee); the fee is kept in `fee` (and `feePercent` when given as %). Totals count the money received and show the fees; the average price per kg is before fees. The last fee used with a buyer is filled in again (`feeForBuyer()`).
- Tax estimate = net result × tax % when the result is positive, counting only the sales, income and expenses marked "counts towards the tax estimate" (a checkbox shown when a tax % is set; on by default). A new entry starts with the choice last used for the same buyer, business or source, else for the same category (`taxChoiceFor`). Entries left out are marked "not for tax" in the list, and the tax line says what amount it was worked out on. Remaining stock is valued at the price of the most recent sale.
- Money amounts use the number format and the grove's currency, with the symbol where the language puts it: "1.234,50 €" in Greek, "€1,234.50" in English, "₺1.234,50" in Turkish (`formatMoney`).
- Receipt photos are left for later (v1.0+).
- **The Money page** opens with the calendar year and the three add buttons (− Έξοδο · Πώληση ελαιολάδου · + Έσοδο), then the **year's result**: the net result large (green when positive, red with "−" when not), a bar splitting income (green) from expenses (plum, `--spend`) with both amounts, and below it the result after tax and the value of the oil in stock. Then **Όλα · Έσοδα · Έξοδα** (with counts) picks what is shown in both the category bars and the list; the choice is kept while an entry is edited. The bars (`categoryBars()`): with Όλα, income categories (oil sales first, with kg sold, average price and fees under them) and then expense categories, on one scale so a small cost looks small beside the sales, with "+"/"−" and each one's share of its kind; with Έσοδα "Where the income came from", with Έξοδα "Where the money went", each on its own scale. On a computer the summary and bars are on the left and the choice and the list on the right.
- After saving an entry the form closes back to the page beneath; the Money page is then on the calendar year of its date (the Oil page on the season of an extraction), and the save message names it, so past entries never seem to disappear.

## Reports — v0.4

**One design language (v0.37).** Every report has the same order, so none is a wall of text:
1. **Report chips**: one row that scrolls sideways, fading (with an arrow) on the side that has more.
2. **Title and question**, with the year (or what to compare with, under a small "Compare with", offering every earlier year with data and the average) on the right as a pill: *Current year 2026 · How the year is going so far*, *Fields · How each field did*, *Years · How each year went*, *Yield · When the olives give the most oil*, *Costs · What each kilo of olive oil costs you*, *Records · The best moments of your olive grove*. Charts stop growing at 600px wide on a computer. Tile texts are never italic; a tile can say in bold what its number measures.
3. **Answer tiles** (`ui/report/AnswerTile.vue`), centred like the home page's figure boxes (on a computer four to a row, or two or three sharing the whole width so they line up with the card below), with a NEW tag sitting on the top edge: a name, a large number with its unit at the same weight ("2.400 kg", a smaller "(estimate)" beside it), one or two short lines of what it is or where it comes from, and a change chip in words with ▲/▼ ("▲ 14% on last year"), never colour alone.
4. **One chart card** (`ChartCard.vue`): chips that pick what it shows, the chart, and one sentence saying what to see.
5. **Details** (`DetailsFold.vue`), closed at first: the full tables and calculation lines the reports had before, and the CSV download. Nothing was removed, only folded away.
6. **How these are worked out** (`HowItWorks.vue`): the long notes open in a sheet instead of sitting on the page.

The reports in it: **This year** (four boxes, two by two on a phone and in one row on a computer: olive oil with the net amount, olives with the amount in the farm's collecting unit ("127 τσουβάλια") and the productions, both with "(estimate)" and "made / weighed … so far" while olives wait for the mill; trees with a bar; harvest days with trees a day; oil and trees compared by the same day with the year or average picked, and harvest days with a plain grey note of that year's days by the same day ("πέρυσι 4 μέρες", `harvestDaysByDay()`), since fewer days is neither better nor worse; the running-totals chart; weigh-ins, estimates, units per harvest day and trees per work day under Details). **Fields** (season picker; best field and all fields; the fields ranked as bars by *Olive oil per tree · Olive oil per field · Olives per tree · Olives · Yield*, each against its own average of earlier years; olives in the collection unit or kilos with a switch; the shaded fields × years table under Details). **Years** (best year and the average of earlier years, each saying what it measures; bars per year with this year highlighted and a dashed average line; pills *Olive oil produced · Net olive oil · Olives · Yield*; for olives a switch between the main collection unit (as entered on harvest work, also years before their first pressing; other units are not counted) and kilos (weighed at the mill), like in Fields; the details table and CSV have both). **Yield** (season picker; average yield against the year before, best production; the chart of up to three years; every production under Details). **Costs** (year picker; what each kilo sold left above break-even, with break-even and the average price on one line and the gap between them shaded green for profit or in the expense colour for loss (one break-even price only, no separate cost per kg, to keep it simple); expenses, income other than sales, net quantity of olive oil; break-even or average price year by year; when the prices bunch up, the price line zooms in, leaving half the spread free on both sides, and labels both ends; otherwise it runs from 0 to 20% past the highest price, so no label sits on the edge). **Records** (a banner for records broken this year, four record cards with a nickname, a light line, what the number measures and a NEW tag; while the harvest is going on (olives waiting for the mill, or harvest work in the last 30 days, `harvestGoing()`), "Almost there!" bars for season records within reach; afterwards a short wrap-up ("Good work this year! … Here's to next year!", or "Your best year yet!", `seasonWrapUp()`); all-time totals, *put another way*, and all records under Details). Logic for these answers in `core/reportViews.ts`.

The older notes below describe what each report counts.

0. **This year** (the first tab): how the current farming year is going. Units collected (e.g. sacks) and in how many harvest days, olives in kg (the mill weights of this year's productions, plus an estimate for units not yet weighed: kg per unit from this year's weigh-ins, else earlier years', else the user's estimate in Settings; each weigh-in is listed with the exact kg per unit of the harvest days that went into it, and a production entered without harvest days ticked is taken to cover its weight's worth of the waiting units), oil (and after mill charges; plus the oil to expect from the olives not weighed yet: their estimated kg × this year's average yield, or until this year's first production the most recent earlier year's, before and after the mill's charges; when it cannot be told yet, a note says what it waits for: the first harvest, the first production, or what a unit weighs), units per harvest day, trees harvested out of all trees in the fields in use (a bar), and trees per work day for each task type where trees are entered. A chart of running totals through the year (one chip per harvest unit, oil, or trees harvested), with lines joining the days something was added, compared with an earlier year the user picks (up to four, newest first) or the **average** of the earlier years (dashed). While the harvest goes on, this year's line runs on, flat, to today; once every field is finished it ends on its last day, like the earlier years (`harvestFinished`). The line charts (this year, yield) are drawn at the size they have on screen (`ui/chartSize.ts`): as wide as their card, and taller on a computer (up to 360 px), with text at its normal size. Tapping or hovering a point shows its details in a box under the chart that always keeps room for two lines, so the chart never changes height (all report charts); under the chart: "By today: this year 24,5 sacks, last year 37,5 sacks (−35%)" and the whole-year total of the comparison. Logic in `core/yearReport.ts`.
1. **Field × year comparison**: olives collected (units, the default), oil kg, olives per tree, oil per tree or yield (each field's share of the olives and oil of the productions it went into), by field and year, with a caption naming the unit ("In sacks per tree"). Shows alternate bearing at a glance.
2. **Years side by side**: olives (καρπός), oil, oil after charges and yield per year in a table; chips choose which one the bar chart shows, and every bar carries its value.
3. **Yield through the year**: yield of each extraction by date (axis in the farm's yield style: 1/4, 1/5… or %), for up to three years the user picks (more cannot be told apart reliably by colour), with date labels on the 1st and 15th of each month.
4. **Cost of your oil (per calendar year)**: income, expenses, net; one break-even price. Money stays per calendar year and is set against the oil of the farming year with the same number: the 2026 costs of pruning, spraying and harvest produce the 2026 oil (including mill visits in January–February 2027). Break-even price = (all expenses − all income other than olive oil sales) ÷ net oil; what each kilo left = average sale price − break-even price.

5. **Records**: all-time bests (best year for olive oil produced, matching the home page default and for yield, best field-year for oil per tree, field with the most oil, best and biggest production, biggest harvest day, most trees in a day, lowest acidity, best sale price), the numbers **put another way**, and lifetime totals. Logic in `core/records.ts` and `core/comparisons.ts`.
   - *Put another way* replaces achievement badges, which did not suit growers. This year's and all years' oil, olives and trees are compared with everyday things (volume: bottle … Olympic pool; weight: 17-kilo oil tin, donkey, cow, small car, farm pickup, elephant, lorry, blue whale; length: Parthenon, football pitch, running track, Rio–Antirrio bridge), plus "oil for a family of four for N years" (about 12 kg per person a year in Greece) and "N village salads".
   - Not a fixed list: for each number the objects that fit best are found (a few of them, not 0.0004 of a pool) and said the way people do ("6½ bathtubs", "about a cow", "¾ of a cow"). Which one shows changes daily and with *Show another*, never the same object twice on the screen. Each card says what comes next ("18 litres more for 7 bathtubs") with a bar from the last whole one.
   - "This year" is the latest farming year with a production (until the first one, the year before, named).

How they work:
- All reports are on one Reports page (in the bottom bar), one tab each, with a one-line question under the title and an empty-state hint.
- Field oil is the field's share of each extraction by olive weight (the same estimate as the Oil page). "Per tree" uses the trees entered as harvested, or the field's tree count when none were entered. Cells are shaded stronger for better values (darker on the light theme, lighter on the dark one), with a one-line legend under the table. Kilos are compared with the highest cell in the table. Yield is placed on a fixed scale of usual yields, 1/7 (poor) to 1/4 (very good), widened to the farm's own lowest and highest when those go further (`yieldShare`), so a good year looks good on its own. Tapping a cell shows its details.
- Charts are plain SVG (no chart library): bars for season totals, lines for yield (up to three seasons, each season keeping its colour). Every mark can be tapped for its numbers; tables carry the same data.
- CSV export of each report: `;` columns and decimal commas in Greek number style, `,` and decimal points otherwise, UTF-8 with BOM so Excel shows Greek text.

Ideas for later: harvest progress compared with last season; kg per unit over time; charges as % of oil per season; acidity by field and date; rain vs yield (see Weather integration); labour days per field; CSV/PDF export of any report.

## Settings

### Where each setting goes

The list, top to bottom (v0.60). Each person sees only the rows they may use.

1. **Λογαριασμός** (with a server): sign-in, password, sync now, sign out, your name, passkeys, devices.
2. **The grove**, under its name, most used first:
   **Χωράφια** (fields, trees, order) · **Άτομα** (grove administrators, with a server) ·
   **Ελαιοτριβείο και ελαιόλαδο** (first, each person's yield format, 1/4,3 or 23,2%; then mills, charges and their usual %, where olive oil is kept, home page net olive oil; people who see olive oil or reports but not the grove's settings get this row with only their yield format) ·
   **Μονάδες συλλογής** · **Εργασίες** (worker logging, task types) · **Οικονομικά** (currency, tax, categories) ·
   **Στοιχεία ελαιώνα** (grove name, year start month, kilos or pounds) ·
   **Αντίγραφο σε αρχείο** (grove administrators: save or load the grove; without a server, when it was last saved, since that file is the only copy).
3. **Σε αυτή τη συσκευή**: **Γενικά**: language, appearance, number format, date format (and your name without a server). Everyone sees it.
4. **Διακομιστής** (installation administrator only): **Ασφάλεια** (events, phone notifications) · **Λογαριασμοί και αντίγραφα** (accounts on the server, server backups, the update notice).
5. **Σχετικά και άδειες**, last, for everyone: logo, version, Mazono's licence in plain words (AGPL-3.0), the name and logo (TRADEMARKS.md), and the open-source software it uses. That list is made at build time from what is really shipped (`build/licenses.ts` → `licenses.json`, `third-party-licenses.txt`): the packages in the app's bundle plus the icons and the offline worker, and the server's dependencies with theirs; the page shows the ones named in package.json, and links to every package with its full licence and notice files.

**Where a new setting goes:**

- **Kept on this phone** (or a matter of how one person reads things) → Γενικά when it is general (language, appearance, number and date format). One tied to a topic goes in that topic's section instead, where people look for it, with a line saying it is only for this phone: the yield format sits at the top of Ελαιοτριβείο και ελαιόλαδο (moved there from Γενικά in v0.60.2).
- **For the whole grove, about a topic** → that topic's section (anything about mills or olive oil in Ελαιοτριβείο και ελαιόλαδο, money in Οικονομικά, work in Εργασίες).
- **For the whole grove, with no topic of its own** → Στοιχεία ελαιώνα.
- **For the whole server** → under Διακομιστής, for the installation administrator only.
- **About you, whichever phone** → Λογαριασμός.
- A new section takes its place in its group by how often people change it: what changes every season first, what is set once at setup last.
- Settings that only change how something is shown can be each person's (with the grove's as the starting point); those that change what people type or say to each other stay the same for the whole grove: kilos or pounds (everyone copies the same mill tickets), currency, the year start.

- **Language**: chosen per phone and open to everyone, whatever their permissions; it is kept when signing out. The grove's language is only the starting point for a phone that has not chosen one (and is updated when someone who may change settings picks a language). *(v0.5b)*
- **Number format, date format and yield format** (each person's own since v0.60: numbers and dates in Settings → Γενικά, the yield at the top of Settings → Ελαιοτριβείο και ελαιόλαδο): kept on the phone like the language (`ui/displayChoices.ts`, `core/displayChoices.ts`). Until a phone chooses, the grove's choice holds; it is set in setup, and whenever someone who may change the grove's settings chooses on their phone, their choice also becomes the grove's, so it is the starting point for everyone who has not chosen. What is saved never changes, so people in one grove can see them differently; typed dates are read in the phone's own order. The yield format (1/4,3 or 23,2%) shows only to people who see olive oil or reports. Setup asks for the grove's yield format beside currency and weight, with a guess already picked from where the grower is, the way their mills write it (`core/yieldGuess.ts`, v0.61): the time zone's country, else the browser's region, else the language. A ratio in Greece, Cyprus, Turkey, North Africa and the Middle East; a percent in Spain, Italy, Portugal, France and elsewhere. Turkey and Portugal are still to be confirmed by growers there. Numbers and dates (two settings since v0.49, each open in every language): numbers Automatic · 1.234,5 · 1,234.5 · 1 234,5; dates Automatic · 15/11/2026 · 11/15/2026 · 2026-11-15. People mix them (a Greek grower in California, an Arabic speaker with a decimal point), so neither follows from the language. Numbers are written with the language's own locale when it already writes them the chosen way (Greek 1.234,5 stays el-GR), else with one that does (`numberLocaleFor`); numeric dates are built in the chosen order (`numericDate`), and typed dates are read in it. Dates with month names stay in the app language (English also follows the order: 15 Nov / Nov 15). Automatic: the language's style, or the browser's country (and for English the time zone, since browsers do not pass on the system's region). Groves that chose the old combined Greek / British / American keep the same look (`formatChoices`).
- **Kilos or pounds** (v0.48): chosen in setup (pounds guessed only in the United States, by time zone or browser country) and in Settings → Στοιχεία ελαιώνα. Weights are always saved in kilos; only what is shown and typed changes (`core/weight.ts`, `showKg`/`saveKg` and `showPerKg`/`savePerKg` in `i18n`). Prices follow: per pound when weights are in pounds, so kilos × price stays the same money. Every text's word for kilos becomes the word for pounds in its language (an i18next post-processor: kg → lb, κιλά → λίβρες, chilo → libbra, كغ → رطل), except comparisons with things weighed in kilos (the 17-kilo tin) and the choice itself. Editing something saved in kilos and saving it unchanged keeps the exact kilos.
- **Currency**: chosen in setup (guessed from the time zone or country: Tunisia → TND, Türkiye → TRY, otherwise euros) and in Settings → Οικονομικά. It only changes the symbol and its place (`formatMoney`); amounts are never converted. Groves made before have euros. Browsers do not pass on the operating system's region setting (e.g. macOS English with region Greece), so "Automatic" also looks at the time zone. Date fields show dates in this format rather than the browser's. *(v0.2)*
- **Fields, units, task types**: add, edit, archive (never delete fields with history; an unused unit can be deleted), colours, icons, active months. *(v0.1)*
- **Optional modules**, off by default and set per farm: Labour (workers, hours; wages and costs later). *(v0.1)*
- **Data**: JSON backup export/restore *(v0.1)*; CSV export, spreadsheet import, sync status, automatic backups *(later)*.
- **Mill and charges**: mills, charge types with default %, storage locations. *(v0.2)*
- **Finance**: categories, tax estimate %. *(v0.3)*
- **Users and farms**: invitations, roles, switching farms, instance admin. *(v0.5)*

## Future features

These are planned but not yet scheduled in detail. Open an issue before starting on one.

**Several groves, or groups of fields** (to discuss before any work)

- Today: with a server an account can have several groves and every device syncs them all; each grove has its own fields, mills, stock, money, reports and people. Without a server a phone holds one grove.
- What growers need: land in two villages, or family plots kept apart (a parent's and their own), seen separately and together.
- Options: (a) **groups of fields** inside one grove, a group name on each field («Πάνω χωριό», «Του πατέρα»), with the Journal, harvest progress and reports filtered by group and a total; one set of mills, stock and money. (b) **several groves on a phone without a server**, with a view across groves in the reports. (c) Both.
- To decide: whether olive oil stock and money are split by group; whether a person's access can be limited to one group; how a grower moves from one grove to groups (or back) without losing history.

**A report for workers** (with the Labour module)

- The Labour module records workers and hours on each task, but nothing adds them up yet.
- Per worker and period (week, month, season): days, hours, tasks and fields; with a wage per day or hour, what is owed and what was paid (from Money's labour expenses).
- Per field and task: labour days and hours, and labour cost per kilo of olive oil (beside the cost report).
- A short summary to send to a worker («Νίκος, Νοέμβριος: 18 μέρες, 6 στο Καμίνι…») and CSV like the other reports.
- To decide: a wage per worker or per task; whether workers are names only or people with accounts.

**A shorter README**

- The README has grown to about 400 lines and 3,600 words: a long feature tour (Home page, Field work, Mill and olive oil, Money, Reports, Languages, People and sync) and a long "Run it" (Docker alone is about 125 lines, plus updating, security and development).
- Keep on the front page what a visitor decides from: what Mazono is and who it is for (made for the field), a few screenshots, the demo link, the quickest install (`docker compose` in a few lines), how updates arrive, the licence.
- Move the rest into `docs/` and link it: the feature tour (`docs/FEATURES.md`), installing and running in full, HTTPS, the edge channel, environment settings and backups (`docs/INSTALL.md`), security (`docs/SECURITY.md` or GitHub's security page), development, project layout and translating (`CONTRIBUTING.md`).
- Check every link into the README still works (the demo bar's «Εγκατάσταση» points at `#run-it`, and the release notes link to it).

**Better defaults for a new installation**

- Goal: a grower logs the first harvest day without opening Settings.
- Review what a new grove starts with: collecting units (sack about 50 kg, half sack), task types with their colours and the months they are suggested, expense and income categories, mill charges and their usual %, the year start month, worker logging off. Already guessed from where the grower is: currency, kilos or pounds, yield format (v0.61).
- Ideas: defaults by country (units, common mill charges, the year start by hemisphere), confirmed with growers there before relying on them; one question in setup about how the olives are collected (sacks, crates, bins, straight to the mill).
- Learn from use: what new installations and demo visitors change first after setup (from growers who agree to share it).

**Olive oil in litres** (needs confirmation before any work)

- In Tunisia mills speak of the kilos of olives needed for one **litre** of olive oil (9 to 12 kg early in the 2026 season), and olive oil is priced by the litre; Portugal often speaks of litres too. Mazono counts olive oil in kilos everywhere, so a grower there would see other numbers than on the mill's ticket: about 8% apart (a litre weighs about 0.916 kg).
- Idea: a grove setting «Ελαιόλαδο σε: κιλά / λίτρα» in Στοιχεία ελαιώνα, beside kilos or pounds (the whole grove, since everyone copies the same tickets). It changes how olive oil amounts, stock, prices per unit and the yield are shown and typed; everything is still saved in kilos. With litres the yield reads «4,6 kg for 1 litre» (ratio) or «21,8 litres per 100 kg» (percent). Setup would guess it from the country.
- To confirm first, with growers or mill tickets from Tunisia and Portugal: whether tickets give litres, kilos or both, how sales are priced, and which density mills use. Palestine and Syria often count olive oil in tins (تنكة, about 16 kg), a separate question.
- Its own pull request: it touches olive oil amounts, stock, sales and reports, not one setting.

**Daily reminder**

- Once a task has been logged in the current season, a notification at 16:00 on any day with no entry: "Nothing logged today — what did you do?". Tapping it opens the task form.
- The time can be changed, or reminders turned off, in Settings.
- The user can mark a task as "ended for this season" (on the task form or from the reminder). When every started task has ended, reminders stop until a new task is logged.
- Limitation: a web app gets scheduled notifications only through web push from the server (on iPhone only when added to the home screen, iOS 16.4+). Reminders therefore arrive with the sync server; the native apps can schedule them on the phone itself.

**Location-aware default field**

- Each field can store its centre: "Use my current location" while standing in it, or a pin on a map (OpenStreetMap).
- On the task form, if the phone is within about 300 m of a field's centre, that field is preselected, ahead of "last field worked". If several are close, the nearest wins.
- Location is used only while the app is open, only with permission, and never leaves the farm's own data.

**Equipment log**

- Equipment list (tractor, olive shaker, chainsaw, brush cutter, sprayer, nets): name, type, purchase date, notes.
- Use: link equipment to task entries, or log hours and fuel.
- Service: date, work done, cost (added to Money as an expense), next service due by date or hours, with a reminder.

**Weather integration**

- Daily rain and temperature from local weather services: in Greece the meteo.gr / National Observatory of Athens stations, with Open-Meteo as a free worldwide fallback. The nearest station is chosen from the fields' locations.
- Reports: rain in chosen months (e.g. Sep–Nov) against oil yield and olives per tree, one point per season. With few seasons the app labels it as an indication, not proof.
- Open question: meteo.gr has no official public API, so its terms need checking; a CSV import of station data is the fallback.

**Tasks per tree (optional)**

- Off by default; for growers who want to follow individual trees. Example: while harvesting, mark tree 12 for pruning later in the season.
- **Tree number per field**: numbering restarts at 1 in every field ("Monastiri #12"), which is easier to remember than one farm-wide number. Only trees that need it get a number; the field's tree count stays the main figure.
- **Marking the tree in the field**, whichever suits the grower: a number sprayed on the trunk, a numbered tag nailed to the bark, or an NFC tag. The NFC tag stores a link to that tree, so scanning it with any phone opens the tree in the app (iPhones read link tags natively; Android too). A printed weatherproof QR code is a cheaper alternative.
- **Marks**: needs pruning, sick / pests, did not bear, replant, or a custom note, with an optional photo. Added in two taps from the harvest screen ("Mark a tree" → number → mark).
- **Follow-up**: when pruning that field, the task form lists the marked trees ("3 trees marked: #4, #12, #18") and ticking them off closes the marks. Each tree keeps its own history.
- Data: Tree (farm, field, number unique per field, optional NFC tag id, location, notes) and Tree mark (tree, mark type or task type, note, photo, created, done).

## Decisions

| Topic | Decision |
| --- | --- |
| Users | Multiple users. One installation hosts many farms, each with its own group of users. |
| Harvest split | One day's harvest can be split across several extractions. |
| Unit weights | Optional; the app calculates them from collected data. |
| Farming year | Starts 1 March (spring work) and ends in February, named by its year ("2026"); configurable. Money uses calendar years. |
| Labour | Opt-in module, off by default. |
| Fertilizer cost per field | Not included. |
| Spreadsheet import | To be decided; maybe selected seasons, or test data only. |
| Weather | Planned: local weather services, rain vs oil yield in reports (see Future features). |
| Licence | AGPL-3.0-or-later from November 2026 (MIT up to version 0.12.0). Contributors sign the CLA (`CLA.md`); the name and logo are covered by `TRADEMARKS.md`, not the AGPL. |
| Hosting | Docker on any host: a VPS with public access, or a home lab reached through Tailscale. |

## Known concerns

| Concern | How the design handles it |
| --- | --- |
| Mixed units in one harvest (1 pallet bin + 3 sacks) cannot be compared without weights | Optional unit weights, learned from extractions over time. |
| Oil per harvest day is never measured | Proportional allocation, shown as estimates (≈). Taking each field's olives to the mill separately gives exact figures. |
| Trees are not all harvested every year | "Field finished" closes a field for the season regardless of the count. |
| Harvest and pruning seasons overlap | Default by active months, then by the most recently logged task. |
| Data only on one phone can be lost | Offline-first with server sync (v0.5), scheduled backups and one-tap export. |
| Farming year ≠ tax year | Field work and oil use farming years (March–February); money uses calendar years. |

## Roadmap

1. **v0.1 — Field log** ✅: setup wizard, fields, units, Today screen (four tasks + custom), journal and calendar, offline storage, EN/EL, multi-farm data model.
2. **v0.2 — Mill and stock** ✅: extraction form with charges, harvest linking with splits and allocation, season overview, stock by vintage and location.
3. **v0.3 — Money** ✅: expenses, sales (deducting stock), other income, totals by calendar year.
4. **v0.4 — Reports** ✅: the four reports above, CSV export. Redesigned in v0.37 to one design language (answer tiles, one chart, Details, How these are worked out).
5. **v0.5a — Server and sync** ✅: server in the Docker image, administrator account, sign-in, offline sync between devices, daily backups.
6. **v0.5b — Users** ✅: administrators and users; per page, a user can see it or also change it; ready-made sets (worker, family, accountant); a temporary first password (typed by the admin or suggested) that must be changed at first sign-in; data a user may not see never reaches their phone; the installation owner can create new groves with their own administrator; one person in several groves; the last administrator cannot be removed; entries show who logged them.
7. **v0.29–0.32 — Home page** ✅: a home page with the season at a glance (rings, field checklist, harvest countdown, oil in stock and sold), this week with past weeks a drag away, and the latest work; a raised + in the middle of the phone's menu; the entry forms slide up as sheets over the page they came from; logo and settings gear at the top right of every phone page.
8. **v0.46–0.49 — Languages and formats** ✅: Spanish, Italian, Portuguese, Turkish, French and Arabic (right to left), with each country's harvest words; currency; kilos or pounds; number format and date format chosen apart. The new languages still need review by native growers.
9. **v0.53 — Confirming success** ✅: a pulse on every save, a burst for a field finished, and a celebration on the home page when the harvest is done; figures count up on the home page.
10. **v1.0+**: several groves or groups of fields, a report for workers, better defaults for a new installation, olive oil in litres for Tunisia and wherever mills count that way (each needs deciding or confirming first, see Future features), Android/iOS builds (Capacitor), weather integration, daily reminders, location-aware default field, equipment log, tasks per tree (tree numbers and NFC tags), Labour reports, spreadsheet import, receipt photos, more languages.
