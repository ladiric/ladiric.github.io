# Site statistics dashboard

One page with the visit statistics of ladiric.me: visits, page views, CV downloads, contact, searches, cards
opened, a daily chart, a calendar, the time of day, devices, pages, referrers, countries.

It reads Cloudflare's data with a **read-only** API token; nothing is collected here.

- **Visits:** Cloudflare Web Analytics (the beacon on the site).
- **Everything else:** the site's own events, which the Worker (`worker/site`) keeps in Workers Analytics Engine.

Only ladiric.me is counted, never the dev server or a local preview. To leave out your own browser, open
https://ladiric.me/?notrack once in it. It is remembered in that browser; `?track` turns counting back on.

## On the dev server

`npm run dev`, then http://localhost:4321/__stats. It needs `CF_ACCOUNT_ID` and `CF_STATS_TOKEN` in `.env` (see
`.env.example`). It answers on this computer only.

## At home, in a container (e.g. a Synology)

The container shows the same page and also keeps an **archive** of the hourly counts in `/data`. Cloudflare
keeps three months; the archive keeps everything from the day the container first runs, and adds a "1 year"
period. It refreshes every six hours, whether the page is open or not.

The image is built on your computer and copied to the server as a file. It is never published to a
registry.

### 1. Build the image (on this computer)

From the repository root:

```
npm run stats:image
```

This builds the image and saves it as `ladiric-stats.tar` in the repository root, which git ignores. It is
built for Intel/AMD servers, which covers most Synology models that run Container Manager. For an ARM
server, run `STATS_PLATFORM=linux/arm64 npm run stats:image` instead.

### 2. Synology (Container Manager)

1. **Import the image.** Container Manager → **Image** → **Action** → **Import** → **Add from file** → choose
   `ladiric-stats.tar`. It appears as `ladiric-stats:latest`.
2. **Make a folder on the NAS**, e.g. `/docker/ladiric-stats`, with two files:
   - `compose.yaml` from this folder;
   - `.env`:
     ```
     CF_ACCOUNT_ID=…
     CF_STATS_TOKEN=…
     STATS_PASSWORD=…   # optional, asked for in the browser (any user name)
     STATS_PORT=8080    # optional, the port on the NAS, if 8080 is taken
     ```
3. **Create the project.** Container Manager → **Project** → **Create** → choose that folder → it finds
   `compose.yaml` → **Done**.
4. **Open the page** at `http://<nas-address>:8080`, or at the port you set as `STATS_PORT`.

### Notes

- **Updating:** run `npm run stats:image` again and import the new `ladiric-stats.tar`. Then go to
  Container Manager → **Project** → the project → **Action** → **Stop**, then **Start**. The archive in
  `data/` is kept.
- **Access:** keep it on your home network. To reach it from outside, use the Synology VPN or a Cloudflare
  Tunnel with Cloudflare Access in front, rather than opening a port. The token can only read statistics, but
  the page shows them to anyone who reaches it.
- **Backups:** `data/archive.json` is the only state. Include the folder in Hyper Backup.
- **Without Synology:** on another server, run `docker load -i ladiric-stats.tar` and then
  `docker compose up -d` in the folder. On this computer, `npm run stats:image` already loads the image, so
  only `docker compose up -d` is needed.
