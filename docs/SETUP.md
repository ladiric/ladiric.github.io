# Setting up ladiric.me: GitHub, GitHub Pages and Cloudflare

This guide takes the site from "a folder on my computer" to "live at https://ladiric.me, with a working
contact form and visit statistics". It assumes you are comfortable in a terminal but have never used
GitHub Pages or Cloudflare Workers.

How the pieces fit together:

- **GitHub** stores the code. Every push to `main` runs a workflow (`.github/workflows/deploy.yml`) that
  builds the site, including the PDF CVs made with Typst, and publishes it on **GitHub Pages**.
- **Cloudflare** runs DNS for `ladiric.me`. It also hosts the small back end at `https://api.ladiric.me`
  (a **Worker**, in `worker/site/`), which sends contact-form messages to your inbox and records visit
  statistics. It also provides **Turnstile** (spam protection) and **Web Analytics** (page views).

Everything here uses free plans.

The site is in English only for now, at `/`, `/plm-manager/` and so on. If more languages are added (`meta.languages` in `src/data/cv.json`), pages move under `/en/…`, `/hu/…`; nothing in this guide depends on that.

Menu names were checked against GitHub's and Cloudflare's documentation in December 2026. Both dashboards
change often. If a menu isn't where this guide says, use the search box: on GitHub it's at the top of the
page, and in Cloudflare it opens with **Ctrl+K**. Places where the docs didn't confirm a detail are marked
**(not confirmed)**.

---

## Checklist

Times are hands-on time. Waiting time (DNS, certificates) is listed separately.

| # | Step | Time | Can run in parallel with |
|---|------|------|--------------------------|
| 1 | [Create the GitHub repository](#1-create-the-github-repository) | 5 min | 5–8 |
| 2 | [First commit and push](#2-make-the-first-commit-and-push) | 10 min | 5–8 |
| 3 | [Turn on GitHub Pages and set the custom domain](#3-turn-on-github-pages) | 5 min, then up to 24 h for HTTPS | 6–8 |
| 4 | [Add the three Actions variables](#4-add-the-three-actions-variables) | 5 min | needs values from 7 and 8 |
| 5 | [Cloudflare DNS: zone active, GitHub Pages records](#5-cloudflare-dns) | 10 min, plus up to 24 h if nameservers change | 1–2 |
| 6 | [Email Routing and Email Sending](#6-email-routing-and-email-sending) | 10 min | 7, 8 |
| 7 | [Turnstile widget](#7-turnstile) | 3 min | 6, 8 |
| 8 | [Web Analytics site](#8-web-analytics) | 3 min | 6, 7 |
| 9 | [Deploy the Worker](#9-deploy-the-worker) | 10 min | needs 5 (zone Active), 6, 7 |
| 10 | [API token and account ID for the local stats page](#10-api-token-and-account-id-for-the-local-stats-page) | 5 min | any time after 9 |
| 11 | [Final checks](#11-final-checks) | 10 min | last |
| 11.1 | [Search engines: Google and Bing](#111-search-engines-google-and-bing) | 10 min | after 11 |
| 12 | [Troubleshooting](#12-troubleshooting) | as needed | |

**Suggested order if the zone isn't Active yet:** do step 5.1 first, because changing nameservers can take
hours. Do steps 1–2 and 6–8 while you wait. Then do step 3, the rest of 5, and steps 9, 4, 10 and 11.

**Good to know before starting:**
- Keep a scratch text file open (outside the project folder, or in `.env`, which git ignores) to hold
  the values you'll collect: Turnstile site key, Turnstile secret key, Web Analytics token, account ID and
  API token. **Don't** put secrets in any file that gets committed.
- `<github-username>` below means your GitHub username. `<your inbox>` means the email address where
  you want to receive contact-form messages.

---

## 1. Create the GitHub repository

1. Sign in at https://github.com (create a free account if you don't have one).
2. Top-right corner: click **+** → **New repository**.
3. Fill in the form:
   - **Owner:** your account.
   - **Repository name:** `ladiric.me` is a good choice. Any name works, because the site is served from
     the custom domain and not from `<github-username>.github.io/<repo>`. Avoid `<github-username>.github.io`
     unless you want that special "user site" repository for this project.
   - **Description:** optional.
   - **Visibility: Public.** On a free GitHub account, GitHub Pages works only from public repositories
     (GitHub's plan page lists "GitHub Pages in public repositories" for GitHub Free). Nothing secret is in
     the repository: the Worker secrets and your inbox address live in Cloudflare, and `.env` is ignored.
   - **Add a README file:** leave **unchecked**.
   - **Add .gitignore:** **None**.
   - **Choose a license:** **None**.

   The project already has its own README and `.gitignore`. Adding them on GitHub would create a commit
   that conflicts with your first push.
4. Click **Create repository**. GitHub shows an empty repository page with setup commands. Leave it open;
   you'll need the URL in step 2.

---

## 2. Make the first commit and push

All commands run in the project folder:

```sh
cd ~/WebstormProjects/ladiric.me
```

### 2.1 Check what will be committed

```sh
git status
```

The repository has staged files, but also untracked files (marked `??`, for example `.github/`,
`src/components/`, `worker/`) and files changed after staging (marked `AM`). Stage everything:

```sh
git add -A
git status
```

Then confirm that nothing private or generated is included. These must **not** appear in the list:

- `.env` (your local secrets)
- `.cv-backups/` (local CV editor backups)
- `node_modules/` (dependencies)
- `dist/` (build output)
- `.astro/`, `.idea/`

They are all listed in `.gitignore`. To double-check, run `git status --ignored`. They should appear
under "Ignored files". `.env.example` **should** be committed: it holds only empty placeholders.

If something private shows up under "Changes to be committed", remove it from the commit with
`git rm --cached <file>`, and add it to `.gitignore`.

### 2.2 Set up authentication (once per computer)

GitHub doesn't accept your account password for `git push`. There are three options:

| Option | What it is | Verdict |
|---|---|---|
| **`gh auth login`** | GitHub's CLI signs you in through the browser and sets up git to use it | **Recommended**: simplest, no keys or tokens to copy |
| SSH key | You make a key pair and upload the public key to GitHub | Fine if you already use SSH keys |
| HTTPS + personal access token | You create a token on GitHub and paste it as the password | Works, but tokens expire and are easy to mishandle |

With `gh` (already installed on this computer at `/usr/bin/gh`):

```sh
gh auth login
```

Answer the prompts:
- **Where do you use GitHub?** → `GitHub.com`
- **Preferred protocol for Git operations?** → `HTTPS`
- **Authenticate Git with your GitHub credentials?** → `Yes`
- **How would you like to authenticate?** → `Login with a web browser`. Copy the one-time code, press
  Enter, paste the code in the browser page and approve.

Check it with `gh auth status`.

### 2.3 Commit and push

```sh
git commit -m "Initial version of the site"
git branch -M main
git remote add origin https://github.com/<github-username>/ladiric.me.git
git push -u origin main
```

- The commit message is your choice. Write whatever describes it for you. Don't add any AI or Claude
  attribution lines to it.
- `git branch -M main` makes sure the branch is called `main`, which the deploy workflow listens to.
- Use the exact URL shown on your new repository's page (the **HTTPS** tab). If you picked SSH instead,
  use the `git@github.com:…` URL.
- `-u` remembers `origin/main`, so later you can just run `git push`.

Reload the repository page on GitHub. Your files should be there.

**What happens now:** the push starts the **Deploy to GitHub Pages** workflow (repository → **Actions**
tab). It will probably **fail or wait** at the deploy job until Pages is turned on in step 3. That's
expected.

---

## 3. Turn on GitHub Pages

### 3.1 Set the source to GitHub Actions

1. Repository page → **Settings** tab (if hidden, open the **⋯** menu → **Settings**).
2. Left sidebar, section "Code, planning, and automation" → **Pages**.
3. Under **Build and deployment** → **Source**, choose **GitHub Actions**.
4. GitHub may suggest workflow templates. **Ignore them**: the project already has
   `.github/workflows/deploy.yml`.
5. Re-run the deploy: **Actions** tab → **Deploy to GitHub Pages** (left list) → **Run workflow** →
   branch `main` → **Run workflow**. Alternatively, open the failed run and click **Re-run all jobs**.

Note: until the custom domain works, the temporary address (`https://<github-username>.github.io/ladiric.me/`)
shows a broken-looking page. The site is built for the domain root (`site: 'https://ladiric.me'` in
`astro.config.mjs`, with no sub-path), so styles and links only work on `ladiric.me`. That's fine.

### 3.2 (Optional, recommended) Verify the domain in your GitHub account

This proves to GitHub that you own `ladiric.me`, so nobody else can point a GitHub Pages site at it. GitHub
recommends doing it **before** adding the domain to the repository. It needs the Cloudflare zone to be
Active (step 5.1).

1. Click your **profile picture** (top right) → **Settings**. This is your account settings, not the
   repository's.
2. Left sidebar, "Code, planning, and automation" → **Pages**.
3. Click **Add a domain**, enter `ladiric.me`, then click **Add domain**.
4. GitHub shows a **TXT record**. Its name looks like `_github-pages-challenge-<github-username>` and its
   value is a random string.
5. In Cloudflare: ladiric.me → **DNS** → **Records** → **Add record**:
   - **Type:** `TXT`
   - **Name:** `_github-pages-challenge-<github-username>` (Cloudflare adds `.ladiric.me` itself)
   - **Content:** the value GitHub showed
   - **Save**
6. Back on GitHub, click **Verify**. If it fails, wait a few minutes and try again. If you left the page,
   open the **⋯** menu next to the domain → **Continue verifying**.
7. **Keep the TXT record** in Cloudflare permanently. Removing it un-verifies the domain.

### 3.3 Set the custom domain

**Order matters.** GitHub says to add the custom domain in the repository settings **before** creating
the DNS records (step 5.2). Otherwise someone else could briefly claim the domain on GitHub Pages.

1. Repository → **Settings** → **Pages** → **Custom domain** → type `ladiric.me` → **Save**.
2. GitHub starts a **DNS check**. It will say the check failed until you finish step 5.2. That's expected.
3. After the DNS records exist and the check passes, GitHub requests a certificate (from Let's Encrypt).
   This can take from a few minutes up to **24 hours**.
4. When the **Enforce HTTPS** checkbox becomes clickable, tick it. This redirects every `http://` visit
   to `https://`.

The project also contains `public/CNAME` with `ladiric.me`. It ends up in the built site. With the GitHub
Actions source, the **Custom domain** setting in step 3.3 is what counts, so do both.

---

## 4. Add the three Actions variables

The build reads three public settings. Without them the site still builds, but the contact form is turned
off and no analytics script is added.

You'll have the values after steps 7, 8 and 9. Come back here then.

1. Repository → **Settings** → left sidebar, **Security** section → **Secrets and variables** →
   **Actions**.
2. Open the **Variables** tab, **not** Secrets. The workflow reads `vars.…`, so a value saved as a secret
   is ignored.
3. Click **New repository variable** three times and add:

| Name | Value | Where it comes from |
|---|---|---|
| `PUBLIC_API_URL` | `https://api.ladiric.me` | Fixed: the Worker's address (step 9) |
| `PUBLIC_TURNSTILE_SITEKEY` | the Turnstile **site key** | Step 7. **Not** the secret key |
| `PUBLIC_CF_BEACON_TOKEN` | the Web Analytics **token** | Step 8 |

These values are public by design: they end up in the page anyone can view. That's why they are
variables and not secrets.

4. Rebuild the site so it picks them up: **Actions** tab → **Deploy to GitHub Pages** → **Run workflow**
   → `main` → **Run workflow**. Any later push to `main` also rebuilds.

Use the same three values in your local `.env` (copy `.env.example` to `.env`) so the dev server behaves
the same way.

---

## 5. Cloudflare DNS

Sign in at https://dash.cloudflare.com.

### 5.1 Check that the zone is Active

1. Open your account. On the **Domains** page (account home), find `ladiric.me`.
2. Look at its status:
   - **Active**: done, go to 5.2.
   - **Pending** / **Pending Nameserver Update**: the domain's registrar is still pointing at other
     nameservers. Fix it as follows.

**Find your registrar** (the company where `ladiric.me` was bought or is renewed):

```sh
whois ladiric.me | grep -iE 'registrar|name server'
```

Look for the `Registrar:` line (for example "Namecheap", "GoDaddy" or "Gandi") and the current
`Name Server:` lines. You can also use the web lookup at https://lookup.icann.org. The renewal invoices in
your email will name the same company.

**Change the nameservers:**

1. In Cloudflare, open **ladiric.me** → **Overview**. It lists the **two Cloudflare nameservers** assigned
   to you (they look like `xxx.ns.cloudflare.com`). Copy them exactly.
2. Log in to the registrar. Find the domain's **Nameservers** / **DNS servers** setting (the wording
   differs per registrar).
3. **If DNSSEC is on at the registrar, turn it off first.** Changing nameservers while DNSSEC is on can
   make the domain unreachable.
4. Replace all existing nameservers with the two Cloudflare ones. Save.
5. Wait. It usually takes minutes to a few hours, at most 24 hours. Check from the terminal:

   ```sh
   dig ns ladiric.me @1.1.1.1 +short
   ```

   When this shows the two `…ns.cloudflare.com` names, go back to Cloudflare. On the domain's
   **Overview**, you can click to re-check nameservers. Cloudflare also emails you when the zone becomes
   Active.
6. After it's Active, you can turn DNSSEC back on through Cloudflare (ladiric.me → **DNS** →
   **Settings** → DNSSEC). Cloudflare then shows a DS record to add at the registrar. This is optional.

### 5.2 Create the GitHub Pages records

Do this **after** step 3.3 (custom domain saved on GitHub).

ladiric.me → **DNS** → **Records**.

**First, remove conflicting records.** Delete any existing `A`, `AAAA` or `CNAME` record for `ladiric.me`
(shown as `@` or `ladiric.me`) or for `www`, if it points somewhere else, such as a parking page from the
registrar. Also delete any wildcard (`*`) record: GitHub warns that wildcards create a takeover risk.
**Don't** touch MX/TXT records that Email Routing or Email Sending added (step 6), or the GitHub TXT record.

Then click **Add record** for each row:

| Type | Name | Content | Proxy status |
|---|---|---|---|
| `A` | `@` | `185.199.108.153` | DNS only |
| `A` | `@` | `185.199.109.153` | DNS only |
| `A` | `@` | `185.199.110.153` | DNS only |
| `A` | `@` | `185.199.111.153` | DNS only |
| `AAAA` (optional) | `@` | `2606:50c0:8000::153` | DNS only |
| `AAAA` (optional) | `@` | `2606:50c0:8001::153` | DNS only |
| `AAAA` (optional) | `@` | `2606:50c0:8002::153` | DNS only |
| `AAAA` (optional) | `@` | `2606:50c0:8003::153` | DNS only |
| `CNAME` | `www` | `<github-username>.github.io` | DNS only |

- These addresses are GitHub's current published values (checked December 2026, from GitHub's
  "Managing a custom domain for your GitHub Pages site" page).
- The `AAAA` records add IPv6. They are optional, but if you add them, add all four.
- The `www` CNAME points to your username's `github.io` host, **without** the repository name. With both
  set, GitHub redirects `www.ladiric.me` to `ladiric.me` automatically.
- **TTL:** leave it on **Auto**.
- **Proxy status:** click the orange cloud so it turns **grey ("DNS only")**.

**Why DNS only (grey cloud) at first?** With the proxy on (orange cloud), visitors reach Cloudflare's
servers instead of GitHub's. GitHub's DNS check and its certificate request can then fail. GitHub's
documentation doesn't discuss Cloudflare's proxy at all **(not confirmed by GitHub)**. Grey cloud is the
setup GitHub's instructions describe, and it's the simple, reliable choice.

Check from the terminal (results may take a few minutes):

```sh
dig ladiric.me +short          # the four 185.199.x.153 addresses
dig www.ladiric.me +short      # <github-username>.github.io, then the same addresses
```

Then go back to GitHub → **Settings** → **Pages**. The DNS check should pass (click **Check again** if
offered). Then wait for the certificate and tick **Enforce HTTPS** (step 3.3).

**Optional, later: switch to proxied (orange cloud).** Only do this after GitHub has issued the
certificate and **Enforce HTTPS** works. It gives you Cloudflare's request counts for direct PDF links
under **Analytics & Logs**.
1. ladiric.me → **SSL/TLS** → **Overview** → set the encryption mode to **Full**. With **Flexible**, you
   get an endless redirect loop, because GitHub forces HTTPS. **Full (strict)** should also work, because
   GitHub has a valid certificate **(not confirmed)**.
2. Switch the `A`/`AAAA`/`CNAME` records to **Proxied**.
3. In Web Analytics (step 8), make sure automatic setup stays **off** (see step 8). Otherwise visits are
   counted twice.
4. Known downside: GitHub may fail to **renew** its certificate while the proxy hides it **(not
   confirmed)**. If GitHub Pages later shows a certificate warning, switch back to grey cloud for a day.

---

## 6. Email Routing and Email Sending

The Worker emails contact-form messages to `<your inbox>`. Cloudflare's free plan only allows sending to
an address you have **verified** in your account. Verifying it happens in Email Routing, and sending
happens through Email Sending. Both are part of Cloudflare **Email Service**. In the current dashboard,
they are under **Compute → Email Service** (older docs say **Email → Email Routing**).

Email Sending is labeled **Beta** in Cloudflare's docs.

### 6.1 Email Routing: verify your inbox

> **If `@ladiric.me` mail is already hosted elsewhere (for example iCloud custom email domain): don't
> onboard the domain in Email Routing.** That would replace your provider's MX records. Skip steps 1–2 and
> only add and verify your inbox under **Destination Addresses** (steps 3–5): destination addresses belong
> to the account and can be added without onboarding. Then onboard **Email Sending** (6.2), which only adds
> records on the `cf-bounce` subdomain. (Cloudflare docs, December 2026: on the Workers Free plan, Email
> Sending delivers only to verified destination addresses.)

1. Dashboard → **Compute** → **Email Service** → **Email Routing**.
2. Click **Onboard Domain**, choose `ladiric.me`, review the DNS records it will add (MX, SPF TXT, DKIM
   TXT), then click **Done**.
   - If it fails with **error 2008**, the domain already has MX records from another mail provider.
     Then you already receive mail for `@ladiric.me` somewhere else. Stop and decide before replacing it,
     using Cloudflare's "Move to Email Routing from another provider" guide.
3. **Email Routing** → **Destination Addresses** → type `<your inbox>` in the form → submit.
4. Open the email Cloudflare sends to `<your inbox>` and click **Verify email address**.
5. The address should now show as **Verified**.

(Optional: you can also add a routing rule so mail sent to, say, `hello@ladiric.me` is forwarded to your
inbox. The Worker doesn't need it.)

### 6.2 Email Sending: allow sending from ladiric.me

1. Dashboard → **Compute** → **Email Service** → **Email Sending**.
2. Click **Onboard Domain**, choose `ladiric.me`, then **Done**. Cloudflare adds these DNS records:
   - `MX` and `TXT` (SPF) on `cf-bounce.ladiric.me`, for bounces;
   - `TXT` (DKIM) on `cf-bounce._domainkey.ladiric.me`;
   - `TXT` (DMARC) on `_dmarc.ladiric.me`, with `v=DMARC1; p=reject;`, only if no DMARC record exists.
3. Leave these records in place.

The Worker sends from `contact-form@ladiric.me` (`FROM_ADDRESS` in `worker/site/wrangler.jsonc`), to your
verified inbox, with the visitor's address as Reply-To.

---

## 7. Turnstile

Turnstile is Cloudflare's free CAPTCHA alternative. It protects the contact form from bots.

1. Dashboard (account home, not inside the domain) → **Turnstile** (or press Ctrl+K and type
   "Turnstile").
2. Click **Add widget** and fill in:
   - **Widget name:** `ladiric.me contact`
   - **Region:** **Rest of World**. This can't be changed later.
   - **Hostname management:** add `ladiric.me` and `localhost`. Adding `localhost` lets you test the
     real form from the dev server. Cloudflare's docs say you can add local hostnames, but advise against
     it for production keys. The trade-off is small for a personal site; you can remove it later.
   - **Widget mode:** **Managed**
   - **Pre-clearance support:** leave it off.
3. Click **Create**.
4. Cloudflare shows two keys. Copy both into your scratch file:

| Key | Used where | Public? |
|---|---|---|
| **Site key** | GitHub variable `PUBLIC_TURNSTILE_SITEKEY` (step 4) and local `.env` | Yes, it's in the page |
| **Secret key** | Worker secret `TURNSTILE_SECRET` (step 9) | **No**: never in the repository or `.env` |

You can view both keys again later on the widget's page.

---

## 8. Web Analytics

Cloudflare Web Analytics counts page views, referrers, countries and page speed, without cookies.

1. Dashboard (account home) → **Analytics & Logs** → **Web Analytics** (or press Ctrl+K and type "Web
   Analytics").
2. Click **Add a site**.
   - If the records are **DNS only** (grey cloud), enter the hostname `ladiric.me` under
     **Set up hostname**.
   - If Cloudflare offers a drop-down instead (for proxied domains), pick `ladiric.me`.
   - Click **Done**.
3. Cloudflare shows a JavaScript snippet like this:

   ```html
   <script defer src='https://static.cloudflareinsights.com/beacon.min.js'
     data-cf-beacon='{"token": "abc123…"}'></script>
   ```

   Copy **only the token value** (the part in place of `abc123…`). It goes into `PUBLIC_CF_BEACON_TOKEN`
   (step 4). **Don't** paste the snippet into any file: the site adds it itself, on `ladiric.me` only,
   never on the dev server. You can find the snippet again under the site → **Manage site**.
4. **Automatic setup must be off.** Automatic setup makes Cloudflare inject the snippet into proxied
   pages, which would count every visit twice. Under **Manage site**, if there's an automatic setup
   option, choose **Disable** or **Enable with JS Snippet installation** (both mean Cloudflare won't
   inject anything). With grey-cloud DNS, Cloudflare can't inject anything anyway, but set it now so a
   later switch to proxied doesn't change it.

---

## 9. Deploy the Worker

Requirements: the zone is **Active** (5.1), and steps 6 and 7 are done.

### 9.1 Node.js

The project requires Node 22 or newer (`package.json` → `engines`). Check:

```sh
node --version
```

If it's missing or too old: on Fedora, `sudo dnf install nodejs`; otherwise, install it from
https://nodejs.org. `npx` comes with Node.

### 9.2 Log in, set secrets and deploy

```sh
cd ~/WebstormProjects/ladiric.me/worker/site
npx wrangler login
```

`wrangler` is Cloudflare's CLI. `npx` downloads it the first time (answer `y` if asked). `login` opens
the browser. Approve access for your Cloudflare account.

Set the two secrets. Each command asks for the value; paste it and press Enter (it won't be echoed):

```sh
npx wrangler secret put TURNSTILE_SECRET   # paste the Turnstile SECRET key (step 7)
npx wrangler secret put TO_ADDRESS         # paste <your inbox>, exactly as verified in step 6.1
```

If wrangler says the Worker doesn't exist yet and offers to create it, answer **yes**. Alternatively, run
`npx wrangler deploy` once first, then set the secrets.

Deploy:

```sh
npx wrangler deploy
```

This uploads `src/index.js` as the Worker `ladiric-site` and attaches the custom domain `api.ladiric.me`
(from `wrangler.jsonc`). Cloudflare creates the DNS record and certificate for `api.ladiric.me` itself.
**Don't** add that record by hand. The Analytics Engine dataset `ladiric_site` is created automatically on
the first event.

### 9.3 Check it

Open https://api.ladiric.me in the browser. It should show:

```json
{"ok":false,"error":"method"}
```

That's correct: the browser sent a GET, and the Worker only accepts POST. If the page doesn't load yet,
wait a few minutes for the certificate.

Useful later: `npx wrangler tail` (in `worker/site`) streams the Worker's live log.

---

## 10. API token and account ID for the local stats page

The dev server has a private stats page at http://localhost:4321/__stats. It shows the custom events
(CV downloads, contact clicks, searches, …) that the Worker recorded. It reads them from Cloudflare, so it
needs your account ID and a read-only API token. These go **only** into your local `.env`, never into
GitHub.

### 10.1 Account ID

Either:
- Dashboard → **Workers & Pages** → **Account Details** section (right side) → click the copy button next
  to **Account ID**; or
- press **Ctrl+K** anywhere in the dashboard, type `Copy account ID` and select it.

### 10.2 API token (permission: Account → Account Analytics → Read)

Cloudflare's docs currently describe **account API tokens**. The exact screens weren't confirmed against
the live dashboard **(not confirmed)**:

1. Profile icon (top right) → **Settings** → **Account settings** → **Access management** →
   **Account API tokens** → **Create token**. (If you only see **My Profile → API Tokens**, that also
   works: **Create Token** → **Create Custom Token** → **Get started**.)
2. **Token name:** `ladiric.me local stats`.
3. Permissions: choose **Start from scratch**, an **Account** policy, and then only
   **Account Analytics → Read**. Nothing else.
4. If asked for account resources, pick **your account** only.
5. Optional: set an expiration date.
6. **Continue to summary** → **Create token**.
7. **Copy the token now.** Cloudflare shows it only once.

### 10.3 Put them in `.env`

In the project folder:

```sh
cp .env.example .env     # only if .env doesn't exist yet
```

Edit `.env` and fill in all values:

```sh
PUBLIC_API_URL=https://api.ladiric.me
PUBLIC_TURNSTILE_SITEKEY=<Turnstile site key>
PUBLIC_CF_BEACON_TOKEN=<Web Analytics token>
CF_ACCOUNT_ID=<account ID>
CF_STATS_TOKEN=<API token>
```

`.env` is ignored by git (check with `git status`: it must not appear). Restart the dev server after
editing `.env`.

---

## 11. Final checks

Wait until the deploy workflow from step 4 has finished (green check in the **Actions** tab).

- [ ] **HTTPS:** https://ladiric.me loads with a padlock. http://ladiric.me redirects to https.
  https://www.ladiric.me redirects to https://ladiric.me.
- [ ] **Pages settings:** repository → **Settings** → **Pages** shows "Your site is live at
  https://ladiric.me", and **Enforce HTTPS** is ticked.
- [ ] **PDF:** download a CV PDF from the site (both languages, if both are linked). It opens and looks
  right.
- [ ] **Contact form:** send a test message from the live site's contact page. It arrives in
  `<your inbox>` within a minute, from `contact-form@ladiric.me`, and replying goes to the address you
  typed in the form. Also check your spam folder. If it doesn't arrive, run `npx wrangler tail` in
  `worker/site` while sending again.
- [ ] **Events:** browse the live site a bit (open a page, download a PDF). Then run `npm run dev` locally
  and open http://localhost:4321/__stats. The events should be listed. Allow a minute or two for them to
  appear. Visits from the dev server are never counted. Open https://ladiric.me/?notrack once in each of
  your own browsers and phones so your visits are left out too.
- [ ] **Web Analytics:** after a few minutes (it can take longer), Cloudflare dashboard →
  **Web Analytics** → ladiric.me shows your visits.
- [ ] **SEO files:** https://ladiric.me/robots.txt, https://ladiric.me/sitemap.xml and
  https://ladiric.me/og.png load. The sitemap lists the CV, every position view, contact and privacy.
- [ ] **Link preview:** paste https://ladiric.me into a LinkedIn post draft (don't publish) or the
  [LinkedIn Post Inspector](https://www.linkedin.com/post-inspector/). It shows the share image, the title
  and the description. LinkedIn caches previews for about a week; the Post Inspector refreshes it.

### 11.1 Search engines: Google and Bing

The site already has what search engines need: a description per page, a sitemap, robots.txt, structured
data about you (schema.org `ProfilePage` and `Person`: name, headline, location, languages and LinkedIn;
no email or phone), and the error page is kept out of results. What's left is telling Google and Bing
the site exists.

1. Go to [Google Search Console](https://search.google.com/search-console) and click **Add property**.
   Choose **Domain**, enter `ladiric.me` and click **Continue**.
2. Google shows a **TXT** record. In Cloudflare → ladiric.me → **DNS** → **Records**, click **Add record**:
   type **TXT**, name `@`, content the value Google showed. Save, then click **Verify** in Search Console.
   (It can take a few minutes.)
3. In Search Console → **Sitemaps**, enter `sitemap.xml` and click **Submit**.
4. In Search Console → **URL inspection**, enter `https://ladiric.me/` and click **Request indexing**.
5. Go to [Bing Webmaster Tools](https://www.bing.com/webmasters), sign in and choose **Import from Google
   Search Console**. It copies the site and the sitemap. (Bing also feeds DuckDuckGo and Ecosia.)
6. Optional: check the structured data with Google's
   [Rich Results Test](https://search.google.com/test/rich-results) on `https://ladiric.me/`.

New sites usually appear in results within a few days to two weeks.

---

## 12. Troubleshooting

**GitHub Pages: the certificate doesn't issue / "Enforce HTTPS" stays greyed out**
- Wait. It can take up to 24 hours after the DNS check passes.
- Make sure the records are **DNS only** (grey cloud), not proxied.
- Make sure there are no extra `A`/`AAAA` records for `@` (old parking records) and no `CAA` record that
  blocks Let's Encrypt. If you have `CAA` records, one must allow `letsencrypt.org`.
- Re-trigger it: **Settings** → **Pages** → **Remove** the custom domain, wait a minute, type `ladiric.me`
  again → **Save**.

**GitHub Pages: "DNS check unsuccessful" / "Domain's DNS record could not be retrieved"**
- Check the zone is **Active** (5.1). Records in a Pending zone are invisible to the internet.
- Run `dig ladiric.me +short`. You should see exactly the four `185.199.x.153` addresses. Anything else
  means a leftover record, or the old nameservers are still cached (wait up to 24 hours).
- `www` must be a `CNAME` to `<github-username>.github.io`, without a repository name or path.
- Click **Check again** in the Pages settings after fixing.

**The workflow fails at the Typst step, or while building the PDFs**
- Open the failed run (**Actions** tab → the red run → the **build** job) and read the first red error.
- "typst: command not found" or a download error: usually a temporary network problem. Use **Re-run all
  jobs**. If it persists, check that `typst-community/setup-typst` still offers version `0.14.2`.
- A font or compile error in the PDF: build locally with `npm run build`. If it works locally but not on
  GitHub, a file the PDF needs (a font, image or data file) probably isn't committed. Check `git status`
  and push the missing file.
- The deploy job fails with a Pages or permission error: make sure **Settings** → **Pages** → **Source**
  is **GitHub Actions** (step 3.1).

**The contact form fails; the browser console shows a 403 from api.ladiric.me**
- The Worker answers `{"ok":false,"error":"origin"}` when the page's origin isn't in `ALLOWED_ORIGINS`
  (`worker/site/wrangler.jsonc`). That value is `https://ladiric.me,http://localhost:4321`. That means:
  - `https://www.ladiric.me` isn't allowed. GitHub normally redirects `www` to the apex, so this only
    happens if that redirect isn't working.
  - The dev server on another port (for example 4322, if 4321 was busy) isn't allowed. Stop the other
    server, or add the origin to `ALLOWED_ORIGINS` and run `npx wrangler deploy` again.
- `{"ok":false,"error":"captcha"}` (also a 403) means Turnstile rejected the token. Check that
  `TURNSTILE_SECRET` belongs to the same widget as `PUBLIC_TURNSTILE_SITEKEY`, and that you pasted the
  **secret** key, not the site key. Re-set it with `npx wrangler secret put TURNSTILE_SECRET`.

**Turnstile fails on localhost**
- The widget's **Hostname management** must include `localhost` (Turnstile page → the widget →
  **Settings** → **Hostname Management** → **Add Hostnames**). Open the dev site as `http://localhost:4321`,
  not `http://127.0.0.1:4321`, unless you add `127.0.0.1` too.
- If `PUBLIC_TURNSTILE_SITEKEY` is empty in `.env`, the site uses Cloudflare's always-passing **test**
  site key. The real Worker then rejects the test token with `captcha`, because its secret is the real
  one. To send real messages locally, put the real site key in `.env`.
- Restart the dev server after changing `.env`.

**Contact form succeeds but no email arrives**
- `TO_ADDRESS` must be exactly the address shown as **Verified** under Email Routing → **Destination
  Addresses**.
- Email Sending must show `ladiric.me` as onboarded, with its DNS records present.
- Run `npx wrangler tail` in `worker/site` and submit again to see the error.

---

### Sources checked (December 2026)

- GitHub: managing a custom domain (IPs, order of steps, Enforce HTTPS); configuring a publishing source
  (Source → GitHub Actions); verifying a custom domain; GitHub's plans (Pages in public repositories on
  GitHub Free).
- Cloudflare: full DNS setup (zone status, nameservers, DNSSEC); Email Routing and Email Service / Email
  Sending get-started pages; Turnstile dashboard widget management and testing keys; Web Analytics get
  started; finding the account ID; creating API tokens.
