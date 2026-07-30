# Self-hosting PocketBase for side-a (Phase 4 sync backend)

This is a copy-pasteable runbook for standing up the **durable, cross-device** backend that
powers sign-in and shelf sync (`docs/roadmap.md` Phase 4). side-a talks to PocketBase through the
`ShelfStorage` seam — `PocketBaseShelfStorage` (`src/lib/shelf/pocketbase.ts`) and the session store
(`src/lib/shelf/session.svelte.ts`) — so **the collection names, fields, and rules below must match
exactly** or the app will not read/write your shelf.

> **Why self-hosted + always-on:** the whole point of Option A is that *you* own the box, so there is
> **no managed free-tier inactivity pause** to get suspended by (the problem we hit with Supabase).
> The `systemd` service in step 3 keeps PocketBase running 24/7 and restarts it on crash/reboot.

You run these steps once, by hand, over SSH. Everything the app expects is fixed and listed here.

---

## 0. Prerequisites

- A Linux VPS you control (any distro with `systemd`; commands below assume Debian/Ubuntu).
- **Caddy already running** on the box as your reverse proxy (it owns TLS — the app never does).
- A DNS `A`/`AAAA` record for a subdomain pointing at the VPS, e.g. `pb.example.com`.
- Shell access as a sudo-capable user.

---

## 1. Install the PocketBase binary (pinned version)

Pin a specific **server** release. The PocketBase server and the `pocketbase` JS SDK the app uses
(`package.json`, currently `^0.27.x`) are **versioned independently** — the current SDK is compatible
with current v0.x servers, so pin the server to the latest stable release and re-test after a major
bump. Check <https://github.com/pocketbase/pocketbase/releases> for the newest tag; `v0.39.10` was
latest at the time of writing.

```bash
sudo useradd --system --home /opt/pocketbase --shell /usr/sbin/nologin pocketbase || true
sudo mkdir -p /opt/pocketbase
cd /opt/pocketbase

PB_VERSION=0.39.10   # set to the latest stable release you verified
curl -L -o pocketbase.zip \
  "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_amd64.zip"
sudo apt-get install -y unzip
sudo unzip -o pocketbase.zip pocketbase
sudo rm pocketbase.zip
sudo chown -R pocketbase:pocketbase /opt/pocketbase
./pocketbase --version   # sanity check
```

PocketBase stores everything (SQLite DB + uploads) in `/opt/pocketbase/pb_data` — that directory is
the only thing you must back up (step 6).

---

## 2. Set your public URL and allowed origins

side-a's browser client calls PocketBase directly, so PocketBase must allow the app's web origin
(CORS). Decide two things now:

- **Public URL** of PocketBase: `https://pb.example.com` (used as `PUBLIC_POCKETBASE_URL`, step 7).
- **Allowed origins**: the origin the side-a web app is served from, e.g. `https://side-a.example.com`.
  Add the Capacitor origins now too so the future mobile build (Phase 5) works without changes:
  `capacitor://localhost` (iOS) and `http://localhost` (Android).

You pass these to `pocketbase serve --origins=...` in the service below.

---

## 3. Run PocketBase as an always-on systemd service

Bind PocketBase to loopback only (`127.0.0.1:8090`); Caddy (step 4) is the only thing that reaches
the public internet.

```bash
sudo tee /etc/systemd/system/pocketbase.service >/dev/null <<'UNIT'
[Unit]
Description=PocketBase (side-a sync backend)
After=network.target

[Service]
Type=simple
User=pocketbase
Group=pocketbase
WorkingDirectory=/opt/pocketbase
# Bind to loopback; Caddy terminates TLS and proxies to it.
# --origins is the CORS allowlist (web origin now; capacitor origins for Phase 5 mobile).
ExecStart=/opt/pocketbase/pocketbase serve \
  --http=127.0.0.1:8090 \
  --origins="https://side-a.example.com,capacitor://localhost,http://localhost"
Restart=always
RestartSec=3
# Hardening
NoNewPrivileges=true
ProtectSystem=full
ProtectHome=true

[Install]
WantedBy=multi-user.target
UNIT

sudo systemctl daemon-reload
sudo systemctl enable --now pocketbase
sudo systemctl status pocketbase --no-pager
```

`Restart=always` + `WantedBy=multi-user.target` is what makes it survive crashes and reboots — the
always-on posture that avoids the inactivity-pause problem.

---

## 4. Front it with Caddy over HTTPS

Add a site block for your subdomain to your `Caddyfile` (typically `/etc/caddy/Caddyfile`). Caddy
provisions and renews the TLS certificate automatically.

```caddyfile
pb.example.com {
    reverse_proxy 127.0.0.1:8090
}
```

```bash
sudo systemctl reload caddy
curl -I https://pb.example.com/api/health   # expect: HTTP/2 200
```

---

## 5. First-run admin + create the exact schema the app expects

### 5a. Create the superuser (admin) account

```bash
cd /opt/pocketbase
sudo -u pocketbase ./pocketbase superuser create admin@example.com 'a-strong-password'
```

Then open the admin UI at `https://pb.example.com/_/` and log in.

### 5b. `users` — auth collection (email/password)

PocketBase ships a default **`users`** auth collection. In the admin UI open it and, under its auth
options, make sure **Identity/Password** (email + password) authentication is **enabled**. side-a
authenticates against this collection by name (`USERS_COLLECTION = 'users'` in
`src/lib/shelf/session.svelte.ts`). Leaving "allow signups" on lets the in-app **Create account**
button work; turn it off if you want to invite users manually.

### 5c. `shelves` — the owner-scoped shelf collection (create this)

Create a new **Base** collection named exactly **`shelves`** with these two fields:

| Field   | Type       | Settings                                                       |
| ------- | ---------- | -------------------------------------------------------------- |
| `user`  | `relation` | Related collection **users**, **required**, **single** (max 1), cascade delete on. Set it **Unique** so each user has one row. |
| `items` | `json`     | Holds the whole `ShelfItem[]` for that user.                   |

Then set the collection's **API rules** to owner-only (a signed-in user only ever sees their own
row). Paste this exact expression into **List**, **View**, **Create**, and **Update**:

```
user = @request.auth.id
```

Leave **Delete** empty/locked (the app never deletes rows; it upserts `items`). These rules and field
names are what `PocketBaseShelfStorage` relies on: it looks a row up with the filter
`user = "<auth id>"`, reads `items`, and creates/updates that single row
(`SHELVES_COLLECTION = 'shelves'` in `src/lib/shelf/pocketbase.ts`).

> **Data model recap:** one `shelves` row per user, the entire shelf stored as a JSON array in
> `items`. The shelf is a small list of album references, so it is deliberately *not* normalised
> per-album — do not add extra fields or a per-track table.

---

## 6. Backups (now your responsibility)

Self-hosting means backups are on you. `pb_data` is a plain directory (SQLite + uploads), so a simple
nightly copy is enough for a personal deployment.

**Option A — admin UI backups (recommended, consistent):** in the admin UI under
**Settings → Backups** you can create/download a consistent snapshot on demand, schedule automatic
backups, and point them at S3-compatible off-box storage. There is **no `backup` CLI subcommand**
(the CLI only has `serve`, `superuser`, `version`), so use the UI/API for one-shot consistent dumps.

**Option B — nightly cron snapshot of `pb_data` (simplest off-box copy):** use SQLite's online
`.backup` so the copy is consistent even while PocketBase is running (avoid a bare `cp` of a live WAL
database).

```bash
sudo apt-get install -y sqlite3
sudo tee /etc/cron.daily/pocketbase-backup >/dev/null <<'CRON'
#!/bin/sh
set -e
STAMP=$(date +%F)
DEST=/var/backups/pocketbase
mkdir -p "$DEST"
# Consistent online snapshot of the SQLite DB (safe while the service is running).
sqlite3 /opt/pocketbase/pb_data/data.db ".backup '$DEST/data-$STAMP.db'"
# keep the last 14 days
find "$DEST" -maxdepth 1 -name 'data-*.db' -mtime +14 -delete
CRON
sudo chmod +x /etc/cron.daily/pocketbase-backup
```

(For a full snapshot including uploaded files, also copy `/opt/pocketbase/pb_data/storage`.)

**Option B — continuous replication:** for point-in-time durability, run
[Litestream](https://litestream.io/) against `pb_data/data.db` to stream the SQLite WAL to S3/B2.
Overkill for a personal shelf, but the option is there.

Test a restore at least once: stop the service, replace `pb_data`, start it back up.

```bash
sudo systemctl stop pocketbase
# ...restore pb_data...
sudo systemctl start pocketbase
```

---

## 7. Point the side-a app at your PocketBase

The app reads the backend URL from the public env var **`PUBLIC_POCKETBASE_URL`** (see
`.env.example` and `src/lib/shelf/pbClient.ts`). It must be the **HTTPS** origin from step 2/4.

- **Local dev:** create `.env` (gitignored) next to `.env.example`:

  ```bash
  PUBLIC_POCKETBASE_URL=https://pb.example.com
  ```

- **Production build/host:** set `PUBLIC_POCKETBASE_URL` in your SvelteKit host's environment
  (build-time/runtime env), pointing at the same HTTPS URL.

If `PUBLIC_POCKETBASE_URL` is **unset or not HTTPS**, the app silently runs in anonymous, local-only
mode (no sign-in UI, shelf saved only in that browser). Loopback `http://localhost`/`http://127.0.0.1`
is accepted only for local development.

---

## 8. Verify end-to-end

1. Open the side-a web app; you should see the email/password controls in the header.
2. **Create account** → the shelf header shows `Synced · <email>`.
3. Add an album, then open the app signed-in on a second device/browser → the same shelf appears.
4. In the PocketBase admin UI, open **shelves** → there is exactly **one row** for your user with the
   albums in `items`.

If sign-in fails with a CORS error in the browser console, re-check the `--origins` list in step 3
matches the exact origin the app is served from, then `sudo systemctl restart pocketbase`.
