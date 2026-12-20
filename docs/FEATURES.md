# What Mazono does

The full tour. For what Mazono is and how to install it, see the [README](../README.md); for the
reasons behind each choice, [DESIGN.md](DESIGN.md).

Season's work is grouped by **farming year**: from the spring work to the end of the harvest and
the last pressing (possibly end of February), named by its year. Money is counted per calendar year.

## Home page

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

## Field work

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
  over the page you were on (on a computer they open from the button you pressed) and close
  with ×, a tap above them, or a drag down.

## Mill and olive oil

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

## Money

- **Expenses** with business name (remembered, with its category), amount, category and invoice no.
- **Olive oil sales**: buyer, kg and price per kg → total, with an optional fee (% or an amount,
  remembered per buyer). The olive oil is taken out of stock, by default from the oldest year at
  the mill, and you cannot sell more than you have.
- **Other income** such as subsidies or VAT refunds.
- **Totals** by calendar year: olive oil sales (kg and average price), other income, expenses,
  net result, an optional tax estimate, and the value of the olive oil still in stock.
- Amounts are in the grove's **currency** (€, ₺, DT, $…); changing it changes only the symbol.

## Reports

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

## Languages and formats

- **Eight languages**, chosen per phone. Each uses the words olive growers there use (*almazara*,
  *frantoio*, *lagar*, *sıkım*, *huilerie*, *معصرة*…), not a word-for-word translation. Arabic is
  right to left: the whole app is mirrored, swipes included; charts still run left to right.
- **Number format** (1.234,5 · 1,234.5 · 1 234,5) and **date format** (15/11/2026 ·
  11/15/2026 · 2026-11-15), chosen apart and available in every language.
- **Kilos or pounds**: everything you see and type follows the grove's choice; the data is always
  kept in kilos, so you can switch at any time.
- The number format, the date format and how the olive oil yield is written (1/4.3 or %) are each
  person's own choice, kept on their phone; until they choose, the grove's choice holds. Setup
  guesses the currency, the weight unit and the yield format from where you are.

## People, sync and backups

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
- The server keeps **14 daily backups** of its database (Settings → Accounts and backups), and a
  grove administrator can save the grove to a file or load one from any phone (Settings → Save to
  a file).
