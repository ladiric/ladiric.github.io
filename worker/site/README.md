# The site's back end (Cloudflare Worker)

Step-by-step setup, GitHub and Cloudflare together: [docs/SETUP.md](../../docs/SETUP.md).

A small Cloudflare Worker beside the static site on GitHub Pages, at `https://api.ladiric.me`:

- **`POST /contact`**: the contact form. The Worker checks the visitor with Cloudflare Turnstile, a hidden
  honeypot field and a minimum time on the page, then emails the message to your inbox, with the visitor's
  address as Reply-To. Your address is a secret of the Worker: never in the page, the repository or the
  browser. Nothing is stored.
- **`POST /event`**: visit statistics. The site sends page views and actions: CV downloads per position,
  the contact link and messages sent, outside links, opened cards and searches. The Worker writes them to
  Workers Analytics Engine (dataset `ladiric_site`, kept three months). No cookies, no IP address.

Visits are also counted by **Cloudflare Web Analytics** (page views, referrers, countries, page speed) in
Cloudflare's own dashboard. The custom events are on the local stats page, `npm run dev` then
http://localhost:4321/__stats.

Everything is on the free plans: Workers Free (100,000 requests and 100,000 data points a day), Turnstile,
Web Analytics, and email sent to your own verified address.

## One-time setup (ladiric.me is already a site in your Cloudflare account)

1. **Domain active.** In the dashboard, open ladiric.me. Its status should be **Active**, meaning the
   registrar uses Cloudflare's nameservers. Under **DNS → Records** the GitHub Pages records must stay:
   four `A` records for `ladiric.me` (185.199.108–111.153) and a `CNAME` `www` → `<user>.github.io`.
   **DNS only** (grey cloud) is the simple choice. Proxied (orange cloud) also works with **SSL/TLS →
   Full** and adds request counts for direct PDF links in **Analytics & Logs**.
2. **Email Routing.** ladiric.me → **Compute → Email Service → Email Routing** → enable (Cloudflare adds the MX/TXT records)
   → **Destination addresses** → add your inbox and click the link in the confirmation email.
3. **Email Sending.** **Compute → Email Service → Email Sending** (beta) → onboard `ladiric.me` and accept the DNS
   records it adds. The Worker sends from `contact-form@ladiric.me` (`FROM_ADDRESS` in `wrangler.jsonc`).
4. **Turnstile.** Account home → **Turnstile → Add widget**: name `ladiric.me contact`, hostnames
   `ladiric.me` and `localhost`, mode **Managed**. Keep the **site key** and the **secret key**.
5. **Web Analytics.** Account home → **Analytics & Logs → Web Analytics → Add a site** → `ladiric.me`. From
   the JS snippet it shows, copy only the **token** value (`data-cf-beacon='{"token": "…"}'`). If it offers
   automatic setup, leave it off: the site adds the snippet itself (on ladiric.me only, never locally).
6. **Deploy the Worker**, from this folder:

   ```sh
   cd worker/site
   npx wrangler login
   npx wrangler secret put TURNSTILE_SECRET   # paste the Turnstile secret key
   npx wrangler secret put TO_ADDRESS         # paste your inbox (the verified destination)
   npx wrangler deploy
   ```

   The deploy also creates `api.ladiric.me` (a custom domain in `wrangler.jsonc`, with its DNS record and
   certificate) and the Analytics Engine dataset (on the first event). Check it: https://api.ladiric.me
   answers `{"ok":false,"error":"method"}` in the browser.
7. **Tell the site.** GitHub repository → **Settings → Secrets and variables → Actions → Variables**:
   - `PUBLIC_API_URL` = `https://api.ladiric.me`
   - `PUBLIC_TURNSTILE_SITEKEY` = the Turnstile site key (step 4)
   - `PUBLIC_CF_BEACON_TOKEN` = the Web Analytics token (step 5)

   Then re-run the deploy workflow (Actions → Deploy to GitHub Pages → Run workflow).
8. **Local stats page.** Create an API token: profile → **API Tokens → Create token → Custom token**, with
   permission **Account → Account Analytics → Read** only. Add it and your account id (Workers & Pages,
   right-hand column) to the project's `.env`, as `CF_STATS_TOKEN` and `CF_ACCOUNT_ID`. See `.env.example`.

## Testing

- `npx wrangler tail` in this folder shows the Worker's log live.
- With `.env` holding the three public values, `npm run dev` and http://localhost:4321/contact/ send real
  messages (the Worker accepts `http://localhost:4321` as well as `https://ladiric.me`; see `ALLOWED_ORIGINS`).
  Statistics are only sent from ladiric.me, so local visits never count.

## Spam protection

- Turnstile, verified on the server (single-use token).
- A honeypot field humans never see; a filled one is accepted silently and dropped.
- Submissions faster than 3 seconds, or from a page older than 2 hours, are dropped the same way.
- Only `ALLOWED_ORIGINS` may post; events from bots (by user agent) are dropped.
