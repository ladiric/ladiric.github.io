// The site statistics dashboard: one page and a small JSON API over Cloudflare's own data. Used in two places:
//   - the dev server, at /__stats (plugin.mjs), with the token from .env;
//   - a container at home (Dockerfile, compose.yaml; e.g. Docker on a Synology), with the token in its
//     environment. There it also keeps an archive of the hourly counts, so the history outlives Cloudflare's
//     three months.
// Two sources, both read with one read-only API token (Account → Account Analytics → Read):
//   - Workers Analytics Engine, the events the site's Worker writes (worker/site): page views, CV downloads,
//     contact, outside links, cards, searches. Columns: blob1 event, blob2 page, blob3 language, blob4 detail,
//     blob5 country, blob6 device. Heavy traffic is sampled, so counts are SUM(_sample_interval).
//   - Cloudflare Web Analytics (the beacon), through the GraphQL API: visits (people arriving on the site).
// Visits from the dev server or a local preview are never sent (the site only counts on ladiric.me), and your
// own browser can be left out with https://ladiric.me/?notrack.
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DATASET = 'ladiric_site';
const HOST = 'ladiric.me';
// What Analytics Engine keeps; longer periods come from the archive.
const LIVE_DAYS = 90;

// Files the page uses. In the container they are copied next to this file (see the Dockerfile).
const FILES = {
	'': { file: 'index.html', type: 'text/html; charset=utf-8' },
	'/logo.png': { file: ['assets/logo.png', '../../public/favicon-192.png'], type: 'image/png' },
	'/fonts/space-grotesk.ttf': { file: ['assets/SpaceGrotesk-Bold.ttf', '../pdf/fonts/SpaceGrotesk-Bold.ttf'], type: 'font/ttf' },
	'/fonts/inter.ttf': { file: ['assets/Inter-Regular.ttf', '../pdf/fonts/Inter-Regular.ttf'], type: 'font/ttf' },
	'/fonts/inter-semibold.ttf': { file: ['assets/Inter-SemiBold.ttf', '../pdf/fonts/Inter-SemiBold.ttf'], type: 'font/ttf' },
	'/fonts/mono.ttf': { file: ['assets/JetBrainsMono-Regular.ttf', '../pdf/fonts/JetBrainsMono-Regular.ttf'], type: 'font/ttf' },
};

// Ranked lists over the chosen period (at most the last 90 days).
const LISTS = {
	pages: `SELECT blob2 AS key, SUM(_sample_interval) AS n FROM ${DATASET} WHERE {period} AND blob1 = 'pageview' GROUP BY key ORDER BY n DESC LIMIT 30`,
	downloads: `SELECT blob4 AS key, SUM(_sample_interval) AS n FROM ${DATASET} WHERE {period} AND blob1 = 'cv-download' GROUP BY key ORDER BY n DESC`,
	referrers: `SELECT blob4 AS key, SUM(_sample_interval) AS n FROM ${DATASET} WHERE {period} AND blob1 = 'pageview' AND blob4 != '' GROUP BY key ORDER BY n DESC LIMIT 20`,
	outbound: `SELECT blob4 AS key, SUM(_sample_interval) AS n FROM ${DATASET} WHERE {period} AND blob1 = 'outbound' GROUP BY key ORDER BY n DESC LIMIT 20`,
	cards: `SELECT blob4 AS key, SUM(_sample_interval) AS n FROM ${DATASET} WHERE {period} AND blob1 = 'card-open' GROUP BY key ORDER BY n DESC LIMIT 20`,
	searches: `SELECT blob4 AS key, SUM(_sample_interval) AS n FROM ${DATASET} WHERE {period} AND blob1 = 'search' GROUP BY key ORDER BY n DESC LIMIT 30`,
	languages: `SELECT blob3 AS key, SUM(_sample_interval) AS n FROM ${DATASET} WHERE {period} AND blob1 = 'pageview' GROUP BY key ORDER BY n DESC`,
	countries: `SELECT blob5 AS key, SUM(_sample_interval) AS n FROM ${DATASET} WHERE {period} AND blob1 = 'pageview' GROUP BY key ORDER BY n DESC LIMIT 20`,
	devices: `SELECT blob6 AS key, SUM(_sample_interval) AS n FROM ${DATASET} WHERE {period} AND blob1 = 'pageview' GROUP BY key ORDER BY n DESC`,
};
// Every event per hour (UTC): the page draws its charts, calendar and totals from these.
const HOURLY = `SELECT formatDateTime(toStartOfHour(timestamp), '%Y-%m-%d %H') AS h, blob1 AS e, SUM(_sample_interval) AS n FROM ${DATASET} WHERE {period} GROUP BY h, e`;
// Visits per hour from Web Analytics.
const VISITS = `query ($account: String!, $since: Time!, $until: Time!, $host: String!) {
	viewer { accounts(filter: { accountTag: $account }) {
		rumPageloadEventsAdaptiveGroups(limit: 10000, filter: { datetime_geq: $since, datetime_leq: $until, requestHost: $host }) {
			count sum { visits } dimensions { datetimeHour }
		}
	} }
}`;

/**
 * The dashboard as a request handler. `path` is the part after the mount point ('' for the page itself).
 * @param {{ env: () => Record<string, string | undefined>, archive?: string }} options archive: a JSON file to
 *   keep the hourly counts in (the container); without it, only Cloudflare's last 90 days.
 */
export function createStats({ env, archive }) {
	const store = archive ? createArchive(archive) : null;

	async function fetchHours(settings, days) {
		const since = new Date(Date.now() - days * 86400000);
		const [events, visits] = await Promise.all([
			sql(settings, HOURLY.replace('{period}', `timestamp > NOW() - INTERVAL '${days}' DAY`)),
			// Asked a week at a time: over longer spans Cloudflare samples the data and the counts get rough.
			Promise.all(
				Array.from({ length: Math.ceil(days / 7) }, (_, i) => {
					const from = new Date(since.getTime() + i * 7 * 86400000);
					const to = new Date(Math.min(Date.now(), from.getTime() + 7 * 86400000 - 1000));
					return graphql(settings, VISITS, { since: from.toISOString(), until: to.toISOString(), host: HOST }).then(
						(data) => data?.viewer?.accounts?.[0]?.rumPageloadEventsAdaptiveGroups ?? [],
					);
				}),
			).then(
				(weeks) => weeks.flat(),
				// Web Analytics is optional: without it the page shows the Worker's figures only.
				() => null,
			),
		]);
		const hours = {};
		for (const row of events) {
			const h = String(row.h).replace(' ', 'T');
			(hours[h] ??= {})[row.e] = Number(row.n) || 0;
		}
		if (visits) {
			for (const row of visits) {
				const h = String(row.dimensions.datetimeHour).slice(0, 13);
				(hours[h] ??= {}).visit = (hours[h].visit ?? 0) + (Number(row.sum?.visits) || 0);
			}
		}
		return { since: since.toISOString().slice(0, 13), hours, visits: visits !== null };
	}

	async function api(url) {
		const settings = credentials(env());
		const wanted = Number.parseInt(url.searchParams.get('days') ?? '30', 10) || 30;
		const maxDays = store ? 366 : LIVE_DAYS;
		const days = Math.min(maxDays, Math.max(1, wanted));
		// The calendar shows the whole history the page can have, whatever the period.
		const span = store ? 366 : LIVE_DAYS;
		const period = `timestamp > NOW() - INTERVAL '${Math.min(days, LIVE_DAYS)}' DAY`;
		const [live, lists] = await Promise.all([
			fetchHours(settings, LIVE_DAYS),
			Promise.all(Object.entries(LISTS).map(async ([name, q]) => [name, await sql(settings, q.replace('{period}', period))])),
		]);
		let hours = live.hours;
		if (store) hours = await store.merge(live);
		const from = new Date(Date.now() - span * 86400000).toISOString().slice(0, 13);
		const hourly = Object.entries(hours)
			.filter(([h]) => h >= from)
			.sort(([a], [b]) => (a < b ? -1 : 1));
		return {
			days,
			maxDays,
			listDays: Math.min(days, LIVE_DAYS),
			visits: live.visits,
			archive: store ? await store.first() : null,
			hourly,
			...Object.fromEntries(
				lists.map(([name, rows]) => [name, rows.map((r) => ({ key: String(r.key ?? ''), n: Number(r.n) || 0 }))]),
			),
		};
	}

	return {
		/** Answers one request; `path` is relative to `base`, where the dashboard is mounted ('' or '/__stats'). */
		async handle(req, res, path, base = '') {
			const url = new URL(req.url ?? '/', 'http://localhost');
			try {
				if (path === '/api') return json(res, 200, await api(url));
				const asset = FILES[path];
				if (!asset) {
					res.statusCode = 404;
					return res.end('Not found');
				}
				res.setHeader('Content-Type', asset.type);
				if (path !== '') res.setHeader('Cache-Control', 'max-age=86400');
				const body = await readFirst(asset.file);
				return res.end(path === '' ? body.toString('utf8').replaceAll('%BASE%', base) : body);
			} catch (error) {
				return json(res, error?.status ?? 502, { error: String(error instanceof Error ? error.message : error) });
			}
		},
		/** Brings the archive up to date (the container does this every few hours, page open or not). */
		async refresh() {
			if (!store) return;
			await store.merge(await fetchHours(credentials(env()), LIVE_DAYS));
		},
	};
}

function credentials(env) {
	const account = env.CF_ACCOUNT_ID;
	const token = env.CF_STATS_TOKEN;
	if (!account || !token) {
		const error = new Error('Add CF_ACCOUNT_ID and CF_STATS_TOKEN (see .env.example).');
		error.status = 400;
		throw error;
	}
	return { account, token, base: env.CF_API_BASE || 'https://api.cloudflare.com/client/v4' };
}

/** One query to the Analytics Engine SQL API, as rows of objects. */
async function sql({ base, account, token }, query) {
	const res = await fetch(`${base}/accounts/${account}/analytics_engine/sql`, {
		method: 'POST',
		headers: { Authorization: `Bearer ${token}` },
		body: `${query} FORMAT JSON`,
	});
	const text = await res.text();
	if (!res.ok) {
		// The dataset appears with the first event; until then Cloudflare reports it as unknown.
		if (/unknown table|does not exist|not found/i.test(text)) return [];
		throw new Error(`Cloudflare answered ${res.status}: ${text.slice(0, 300)}`);
	}
	return JSON.parse(text).data ?? [];
}

/** One query to Cloudflare's GraphQL Analytics API. */
async function graphql({ base, account, token }, query, variables) {
	const res = await fetch(`${base}/graphql`, {
		method: 'POST',
		headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
		body: JSON.stringify({ query, variables: { account, ...variables } }),
	});
	const out = await res.json();
	if (!res.ok || out.errors?.length) throw new Error(out.errors?.[0]?.message ?? `GraphQL ${res.status}`);
	return out.data;
}

/**
 * The hourly counts kept in a JSON file: { "2026-12-27T17": { pageview: 18, visit: 8, … } }. Cloudflare's figures
 * for the last 90 days replace what the file has for those hours; older hours stay as they were.
 */
function createArchive(file) {
	let cache = null;
	let queue = Promise.resolve();
	const load = async () => {
		if (cache) return cache;
		try {
			cache = JSON.parse(await readFile(file, 'utf8'));
		} catch {
			cache = {};
		}
		return cache;
	};
	return {
		merge(live) {
			// One write at a time.
			const run = queue.then(async () => {
				const hours = { ...(await load()) };
				for (const h of Object.keys(hours)) {
					if (h < live.since) continue;
					// Without Web Analytics this time, keep the visits the archive already has.
					const kept = live.visits ? undefined : hours[h].visit;
					delete hours[h];
					if (kept !== undefined) hours[h] = { visit: kept };
				}
				for (const [h, counts] of Object.entries(live.hours)) {
					if (h >= live.since) hours[h] = { ...hours[h], ...counts };
				}
				await mkdir(dirname(file), { recursive: true });
				await writeFile(`${file}.tmp`, JSON.stringify(hours));
				await rename(`${file}.tmp`, file);
				cache = hours;
				return hours;
			});
			queue = run.catch(() => {});
			return run;
		},
		async first() {
			const keys = Object.keys(await load()).sort();
			return keys[0] ?? null;
		},
	};
}

async function readFirst(files) {
	const list = Array.isArray(files) ? files : [files];
	for (const [i, f] of list.entries()) {
		try {
			return await readFile(join(HERE, f));
		} catch (error) {
			if (i === list.length - 1) throw error;
		}
	}
}

function json(res, status, value) {
	res.statusCode = status;
	res.setHeader('Content-Type', 'application/json');
	res.setHeader('Cache-Control', 'no-store');
	res.end(JSON.stringify(value));
}
