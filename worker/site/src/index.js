// The back end of ladiric.me, a Cloudflare Worker beside the static site on GitHub Pages. Two routes:
//
// POST /contact  The contact form. Checks that the visitor is human (Cloudflare Turnstile, a honeypot field and
//                a minimum time on the page), then emails the message to the owner's inbox with the visitor's
//                address as Reply-To. Nothing is stored; the owner's address is a secret of this Worker.
// POST /event    Visit statistics: page views and actions on the site (CV downloads, outside links, opened
//                cards, searches, contact form use), written to Workers Analytics Engine. No cookies, no IP
//                address and nothing else that identifies the visitor is kept.

const LIMITS = { name: 100, email: 200, message: 5000 };
const MIN_MESSAGE = 10;
// A person needs a few seconds to fill in the form; a page older than this is stale.
const MIN_SECONDS = 3;
const MAX_SECONDS = 2 * 60 * 60;

export default {
	async fetch(request, env) {
		const origin = request.headers.get('Origin') ?? '';
		const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim());
		const cors = allowed.includes(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};
		const reply = (status, body) => Response.json(body, { status, headers: cors });
		const route = new URL(request.url).pathname.replace(/\/$/, '');

		if (request.method === 'OPTIONS') {
			return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Max-Age': '86400' } });
		}
		if (request.method !== 'POST') return reply(405, { ok: false, error: 'method' });
		if (!cors['Access-Control-Allow-Origin']) return reply(403, { ok: false, error: 'origin' });
		if (route === '/event') return event(request, env, cors);
		if (route !== '/contact') return reply(404, { ok: false, error: 'route' });

		let form;
		try {
			form = await request.formData();
		} catch {
			return reply(400, { ok: false, error: 'invalid' });
		}
		const field = (name) => String(form.get(name) ?? '').trim();

		// Bots fill in every field, including the hidden one, and submit at once. Answer as if it worked, so they
		// learn nothing.
		const age = (Date.now() - Number(field('started'))) / 1000;
		if (field('website') !== '' || !(age >= MIN_SECONDS && age <= MAX_SECONDS)) return reply(200, { ok: true });

		const name = field('name');
		const email = field('email');
		const message = field('message');
		if (!name || name.length > LIMITS.name || email.length > LIMITS.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
			return reply(400, { ok: false, error: 'invalid' });
		}
		if (message.length < MIN_MESSAGE || message.length > LIMITS.message) return reply(400, { ok: false, error: 'invalid' });

		// Turnstile: the token from the widget, checked with Cloudflare (single use, valid for 5 minutes).
		const check = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				secret: env.TURNSTILE_SECRET,
				response: field('cf-turnstile-response'),
				remoteip: request.headers.get('CF-Connecting-IP') ?? undefined,
			}),
		}).then((r) => r.json(), () => ({ success: false }));
		if (!check.success) return reply(403, { ok: false, error: 'captcha' });

		try {
			await env.EMAIL.send({
				from: { email: env.FROM_ADDRESS, name: 'ladiric.me contact form' },
				to: env.TO_ADDRESS,
				replyTo: { email, name },
				subject: `CV site: message from ${name}`,
				text: `${message}\n\n—\nFrom: ${name} <${email}>\nPage: ${field('page') || origin}\nSent: ${new Date().toISOString()}`,
			});
		} catch (error) {
			console.error('send failed', error?.code ?? error);
			return reply(502, { ok: false, error: 'send' });
		}
		return reply(200, { ok: true });
	},
};

// The events the site sends, each with the fields it may carry (anything else is dropped).
const EVENTS = {
	pageview: ['ref'],
	'cv-download': ['cv'],
	'contact-open': [],
	'contact-sent': [],
	outbound: ['url'],
	'card-open': ['card'],
	search: ['q'],
};
const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

/**
 * One event from the site (sent with navigator.sendBeacon as text, so no preflight), as one Analytics Engine data
 * point. Columns: blob1 event, blob2 page path, blob3 language, blob4 detail (the CV, card, link, search or
 * referring site), blob5 country, blob6 device (mobile or desktop); double1 = 1; index1 = event.
 */
async function event(request, env, cors) {
	const done = new Response(null, { status: 204, headers: cors });
	if (/bot|crawl|spider|headless|preview/i.test(request.headers.get('User-Agent') ?? '')) return done;
	let data;
	try {
		data = JSON.parse(await request.text());
	} catch {
		return done;
	}
	const name = text(data?.e, 32);
	if (!(name in EVENTS)) return done;
	const [field] = EVENTS[name];
	let detail = field ? text(data[field], 200) : '';
	// For the referring site and outside links, only the host and path: no query strings, which can carry ids.
	if ((field === 'ref' || field === 'url') && detail) {
		try {
			const u = new URL(detail);
			detail = field === 'ref' ? u.host : `${u.host}${u.pathname}`.replace(/\/$/, '');
		} catch {
			detail = '';
		}
	}
	if (field === 'ref' && detail === new URL(request.headers.get('Origin')).host) detail = '';
	env.STATS?.writeDataPoint({
		blobs: [
			name,
			text(data.p, 200),
			text(data.l, 8),
			detail,
			request.cf?.country ?? '',
			/Mobi|Android|iPhone|iPad/i.test(request.headers.get('User-Agent') ?? '') ? 'mobile' : 'desktop',
		],
		doubles: [1],
		indexes: [name],
	});
	return done;
}
