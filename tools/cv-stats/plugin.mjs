// A local page of the site's visit statistics, served by the dev server only (`npm run dev`, then /__stats).
// The figures are the events the site's Worker keeps in Workers Analytics Engine (worker/site); this page asks
// Cloudflare's SQL API for them with a read-only token from .env (CF_ACCOUNT_ID, CF_STATS_TOKEN), which never
// leaves this computer. A Vite plugin applied during `serve`: nothing of it reaches the build.
import { readFile } from 'node:fs/promises';
import { loadEnv } from 'vite';

const PAGE = new URL('index.html', import.meta.url);
const DATASET = 'ladiric_site';
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

// The tables on the page: each one query over the chosen period. Columns, as the Worker writes them: blob1 event,
// blob2 page, blob3 language, blob4 detail, blob5 country, blob6 device. Analytics Engine samples heavy traffic,
// so counts are SUM(_sample_interval) rather than COUNT().
const QUERIES = {
	events: `SELECT blob1 AS key, SUM(_sample_interval) AS n FROM ${DATASET} WHERE {period} GROUP BY key ORDER BY n DESC`,
	daily: `SELECT formatDateTime(toStartOfDay(timestamp), '%Y-%m-%d') AS key, SUM(_sample_interval) AS n FROM ${DATASET} WHERE {period} AND blob1 = 'pageview' GROUP BY key ORDER BY key`,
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

/** @returns {import('vite').Plugin} */
export function cvStats() {
	return {
		name: 'cv-stats',
		apply: 'serve',
		configureServer(server) {
			server.middlewares.use(async (req, res, next) => {
				if (!req.url?.startsWith('/__stats')) return next();
				if (!LOOPBACK.has(req.socket.remoteAddress ?? '')) {
					res.statusCode = 403;
					return res.end('The stats page only answers on this computer.');
				}
				const url = new URL(req.url, 'http://localhost');
				const path = url.pathname.replace(/\/$/, '');
				try {
					if (path === '/__stats') {
						res.setHeader('Content-Type', 'text/html; charset=utf-8');
						return res.end(await readFile(PAGE));
					}
					if (path === '/__stats/api') {
						// Read on every request, so a token added to .env works without restarting the dev server.
						const env = loadEnv('development', server.config.root, '');
						const account = env.CF_ACCOUNT_ID;
						const token = env.CF_STATS_TOKEN;
						if (!account || !token) {
							return json(res, 400, { error: 'Add CF_ACCOUNT_ID and CF_STATS_TOKEN to the .env file (see .env.example).' });
						}
						// Analytics Engine keeps three months.
						const days = Math.min(90, Math.max(1, Number.parseInt(url.searchParams.get('days') ?? '30', 10) || 30));
						const period = `timestamp > NOW() - INTERVAL '${days}' DAY`;
						const base = env.CF_API_BASE || 'https://api.cloudflare.com/client/v4';
						const entries = await Promise.all(
							Object.entries(QUERIES).map(async ([name, sql]) => [name, await query(base, account, token, sql.replace('{period}', period))]),
						);
						return json(res, 200, { days, ...Object.fromEntries(entries) });
					}
					res.statusCode = 404;
					return res.end();
				} catch (error) {
					return json(res, 502, { error: String(error instanceof Error ? error.message : error) });
				}
			});
		},
	};
}

/** One query to Cloudflare's Analytics Engine SQL API, as rows of { key, n }. */
async function query(base, account, token, sql) {
	const res = await fetch(`${base}/accounts/${account}/analytics_engine/sql`, {
		method: 'POST',
		headers: { Authorization: `Bearer ${token}` },
		body: `${sql} FORMAT JSON`,
	});
	const text = await res.text();
	if (!res.ok) {
		// The dataset appears with the first event; until then Cloudflare reports it as unknown.
		if (/unknown table|does not exist|not found/i.test(text)) return [];
		throw new Error(`Cloudflare answered ${res.status}: ${text.slice(0, 300)}`);
	}
	const out = JSON.parse(text);
	return (out.data ?? []).map((row) => ({ key: String(row.key ?? ''), n: Number(row.n) || 0 }));
}

function json(res, status, value) {
	res.statusCode = status;
	res.setHeader('Content-Type', 'application/json');
	res.end(JSON.stringify(value));
}
