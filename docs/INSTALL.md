# Installing and running Mazono

The short version is in the [README](../README.md#run-it). This page has the details.

You need a small computer that stays on, with Docker and Docker Compose: any Raspberry Pi 3, 4
or 5, a NAS or the smallest cloud server is enough. Mazono is in alpha: expect changes, and
download a backup now and then.

## 1. Install and start

One file is all you need. Docker downloads the ready-made app, for regular computers and
Raspberry Pi alike:

```bash
mkdir mazono && cd mazono
curl -fsSLO https://github.com/amaninakis/mazono/releases/latest/download/docker-compose.yml
docker compose up -d
```

The app now runs on port **8080** of this computer.

## 2. Reach it over HTTPS

Browsers allow offline use, "Install app" on the home screen, passkeys and notifications only
over HTTPS. Choose one:

- **At home with Tailscale** (nothing opened to the internet): `tailscale serve --bg 8080`, then
  open `https://<machine-name>.<tailnet>.ts.net` on your phones. Each phone needs the Tailscale
  app.
- **A public server with a domain:** point the domain's DNS at the server, then run
  `SITE_ADDRESS=elies.example.org docker compose --profile https up -d`. Caddy runs in front
  and gets the certificate by itself.
- **Plain http** (`http://<server-ip>:8080`) on your own network, or through a VPN such as
  Tailscale, which encrypts by itself. Everything works except passkeys, notifications, offline
  use and installing. The app shows a warning about it, which can be dismissed.

## 3. Create the administrator

Open the app from your own network (your home network, or Tailscale) and choose a username and
password. The first account is the installation administrator.

Opened from anywhere else, for example at a public domain, Mazono first asks for a one-time
setup code, so a stranger who finds a new server cannot take it over before you do. The code is
in the server's log:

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

Do not open the server to the internet with **Tailscale Funnel** until the administrator exists:
visitors through Funnel look as if they were on your own network.

## 4. Add your grove and people

After creating the administrator, either set up your fields and collection units, or choose
**Load a grove from a file** and pick a Mazono file (made in Settings → Save to a file).
Everything goes to the server.

Add people in Settings → People. Each gets a temporary password, chooses their own at first
sign-in, and sees only what you allow.

**Used the app on one phone before?** Open it on that phone at step 3: once the administrator
exists, it uploads everything the phone holds.

## Settings

Optional, in a `.env` file next to `docker-compose.yml`. After changing it, run
`docker compose up -d` again.

| Setting | What it does |
| --- | --- |
| `MAZONO_PORT=8080` | The port on this computer (8080 if not set). |
| `MAZONO_URL=https://elies.example.org` | The address people open; shown in the log at setup. |
| `MAZONO_DATA_VOLUME=my_volume` | Keep the data in a Docker volume you already have. |
| `SITE_ADDRESS=elies.example.org` | The domain for the HTTPS front (`--profile https`). |
| `TRUST_PROXY=10.0.0.5` | Only if a proxy in front is not on this computer or a private network: its address (see Security). |
| `MAZONO_VERSION=0.56.0` | Stay on one release (`latest` if not set), or `edge` for every change as it is merged. |
| `MAZONO_UPDATE_CHECK=off` | Don't ask GitHub once a day whether a new release is out. |

## Updating

When a new release is out, the installation administrator sees it on the home page and in
Settings, with what changed. In the folder with `docker-compose.yml`:

```bash
docker compose pull && docker compose up -d
```

The data stays as it is, and phones pick up the new version the next time they open the app.
Every release is listed under [Releases](https://github.com/amaninakis/mazono/releases). To hear
about releases the server asks GitHub once a day and sends nothing else.

- Installed with `git clone` before releases existed? Run `git pull` once, then update as above:
  the data is kept, because the project's name stays `mazono`.
- Building from the source code instead:
  `docker compose -f docker-compose.yml -f deploy/build.yml up -d --build`.

## Data and backups

Data lives in the `mazono_data` Docker volume (`/data` in the container): the database
`mazono.db` and the last 14 daily copies in `backups/`. Never run `docker compose down -v`: `-v`
deletes the data volume.

- **Keep a copy elsewhere:** Settings → Accounts and backups → **Download a backup now** (or one
  of the daily ones), and keep it on another computer or drive.
- **Restore** (everything: every grove and account, as they were in that backup): **Restore**
  next to a backup, or **Restore from a file…**, then type the word asked for. The server first
  keeps a copy of how things were (`mazono-before-restore-…`), everyone is signed out, and every
  phone loads the restored data after signing in; changes they had not sent are dropped. If the
  app cannot be opened, do the same on the server:

  ```bash
  docker compose exec mazono restore-backup                          # lists the backups
  docker compose exec mazono restore-backup mazono-2026-11-24.db --yes
  ```

  To restore a file from elsewhere, copy it in first:
  `docker compose cp ./mazono-2026-11-24.db mazono:/data/backups/`
- **One grove** can also be saved to a file and loaded from any phone (Settings → Save to a
  file). Loading adds to what is there and never deletes.

## Forgotten password

Anyone but the installation administrator asks their grove's administrator for a new temporary
password. The installation administrator gets a one-time code from the server. In the `mazono`
folder run:

```bash
docker compose exec mazono reset-owner
```

It prints the username and a reset code that works for 15 minutes. In the app tap **Forgot your
password?**, enter the code and choose a new password. Every device is signed out.

## Security

What Mazono does on its own: passwords stored with scrypt and very common ones refused; wrong
passwords slowed down per address and per account; session cookies that page scripts cannot read
and other sites cannot use; changes sent from pages at other addresses refused; permissions
checked on the server for every change; strict browser security headers; setup and the
administrator's password reset only with codes shown on the server.

What is up to you:

- **Don't forward the port on your router.** Reach Mazono from outside only through Tailscale or
  the HTTPS front. To keep the plain-http port for this computer only (with `tailscale serve` or
  Caddy in front), change the `ports` line in `docker-compose.yml` to
  `"127.0.0.1:${MAZONO_PORT:-8080}:8080"`.
- **Plain http is for your own network or a VPN.** On a shared Wi-Fi others could read passwords
  and data.
- **Proxies.** The visitor's address forwarded by a proxy is believed only from this computer or
  a private network (Docker, Tailscale serve, Caddy). If your proxy is elsewhere, set
  `TRUST_PROXY` to its address.
- **Downloaded backups contain everything**, password hashes too: keep them somewhere private.
- **Keep it updated** (see [Updating](#updating)).
- **Phones stay signed in for 90 days** and keep the grove's data, so use a screen lock. If a
  phone is lost, give that person a new password (Settings → People): it signs them out
  everywhere and removes their passkeys.
- **Whoever can use the server's computer can read or reset everything:** protect it like the
  data on it.
