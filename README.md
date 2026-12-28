# ladiric.me

The personal CV site of Richárd Ládi: **https://ladiric.me**

A static site built with [Astro](https://astro.build) from one data file, with a PDF CV for every
view, a contact form and privacy-friendly statistics on Cloudflare. It's hosted on GitHub Pages.

## What it does

- **One source:** the whole CV lives in `src/data/cv.json`, checked against `src/data/cv.schema.json`.
  Items marked `"visibility": "private"` never reach the site or the PDFs.
- **Position views:** besides the full CV (`/`), each target role has its own page (`/plm-manager/`,
  `/solution-architect/` …). It opens the relevant roles, greys out the rest and puts the skills that
  matter first.
- **PDF CVs:** [Typst](https://typst.app) builds a PDF for every view during the build (`cv.pdf` next to
  each page), from the same selection as the page.
- **Search and filter:** a full-text search, plus a skills and tools filter (type `#` on wider screens,
  or use the filter button on phones). Matches are highlighted on the page.
- **Phone layout:** full-screen menu, position and filter windows, and collapsible sections.
- **Languages ready:** every text can hold several languages, and the interface texts live in
  `cv.json` too. With more than one language in `meta.languages`, the site adds `/en/`, `/hu/` … pages
  and a language switcher. It's English-only for now.
- **SEO:** page descriptions, `sitemap.xml`, `robots.txt`, schema.org profile data and a share image
  (`/og.png`, also made by Typst).
- **Contact form and statistics:** a Cloudflare Worker (`worker/site`) sends contact-form messages with
  a Turnstile spam check, and counts page views and actions in Workers Analytics Engine. There are no
  cookies. See `/privacy/`.

## Getting started

You need Node.js 22.23.4 or newer, and [Typst](https://typst.app) 0.14 for the PDFs and the share image.
Without Typst, a local build leaves them out with a warning. The build server requires it.

```sh
npm install
npm run dev      # http://localhost:4321
```

| Command           | What it does                                                        |
| :---------------- | :------------------------------------------------------------------ |
| `npm run dev`     | Starts the dev server at `localhost:4321`                           |
| `npm run edit`    | Starts the dev server and opens the CV editor at `/__edit`          |
| `npm run build`   | Builds the site into `dist/`, with the PDFs and the share image     |
| `npm run preview` | Serves the built site locally                                       |

**Local tools** (dev server only, never part of the build):

- **`/__edit`** is a form-based editor for `cv.json`. It shows languages side by side, validates
  against the schema, and keeps earlier versions in `.cv-backups/`, which git ignores.
- **`/__stats`** is a dashboard of the visit statistics from Cloudflare: tiles, a daily chart, a calendar
  and ranked lists. It needs `CF_ACCOUNT_ID` and `CF_STATS_TOKEN` in `.env` (see `.env.example`). The same
  dashboard also runs at home in a container that keeps the history beyond Cloudflare's three months (see
  [tools/cv-stats/README.md](tools/cv-stats/README.md)).

Only ladiric.me is counted, never the dev server. To leave out your own browser, open
https://ladiric.me/?notrack once in it.

## Project layout

```text
src/
  data/cv.json          the CV: content, views, interface texts
  data/cv.schema.json   its schema
  lib/cv.ts             reads cv.json and builds each view's profile
  lib/pdf.ts            the PDF content and the Typst call
  lib/seo.ts            descriptions, structured data, sitemap pages
  components/           CvPage, SimplePage, PhoneMenu, SiteFooter …
  pages/                routes: CV views, contact, privacy, 404, PDFs, og.png, sitemap, robots
public/                 logo, favicons, company logos, CNAME
tools/
  pdf/                  Typst template and fonts for the PDF CV
  og/                   Typst template for the share image
  cv-editor/            the /__edit editor (Vite plugin)
  cv-stats/             the statistics dashboard: /__stats and the home container
worker/site/            Cloudflare Worker: contact form and event counter
docs/SETUP.md           step-by-step setup: GitHub, Pages, Cloudflare, search engines
```

## Deployment

Every push to `main` builds and deploys the site to GitHub Pages
(`.github/workflows/deploy.yml`). The contact form and the statistics need three public Actions
variables: `PUBLIC_API_URL`, `PUBLIC_TURNSTILE_SITEKEY` and `PUBLIC_CF_BEACON_TOKEN`. Without them, the
form stays off and no analytics script is added.

The full setup, from creating the repository to Cloudflare DNS, the Worker and Google Search Console,
is in [docs/SETUP.md](docs/SETUP.md).

## License

The **source code** is licensed under the [Apache License 2.0](LICENSE). You're free to use, change and
share it, also commercially, as long as you keep the [NOTICE](NOTICE) file and **credit
"Richárd Ládi (https://ladiric.me)"** where your project lists its credits.

Not covered by the license:

- **CV content:** `src/data/cv.json`, the texts on the site and the generated PDFs. This is personal
  data, all rights reserved.
- **Personal logo:** the favicons and touch icon in `public/`, all rights reserved.
- **Company and school logos** in `public/logos/`: trademarks of their owners, used only to name them.
- **Third-party parts** under their own licenses: the fonts in `tools/pdf/fonts/` (SIL Open Font
  License 1.1) and the [Lucide](https://lucide.dev) icons in `src/icons/lucide/` (ISC).

If you build your own CV site from this code, replace `cv.json` and the logos with your own.
