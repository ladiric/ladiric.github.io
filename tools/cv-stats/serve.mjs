// The statistics dashboard on its own, for a container at home (Dockerfile, compose.yaml). Plain Node, no
// packages. Settings come from the environment:
//   CF_ACCOUNT_ID, CF_STATS_TOKEN  Cloudflare account id and the read-only token (Account Analytics → Read).
//   STATS_PASSWORD                 Optional: asks for it (any user name) before showing anything.
//   ARCHIVE                        Where the hourly counts are kept (default /data/archive.json).
//   PORT                           Default 8080.
import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { createStats } from './server.mjs';

const port = Number(process.env.PORT) || 8080;
const password = process.env.STATS_PASSWORD ?? '';
const stats = createStats({ env: () => process.env, archive: process.env.ARCHIVE || '/data/archive.json' });

const allowed = (req) => {
	if (!password) return true;
	const [scheme, value] = (req.headers.authorization ?? '').split(' ');
	if (scheme !== 'Basic' || !value) return false;
	const given = Buffer.from(Buffer.from(value, 'base64').toString('utf8').replace(/^[^:]*:/, ''));
	const wanted = Buffer.from(password);
	return given.length === wanted.length && timingSafeEqual(given, wanted);
};

createServer((req, res) => {
	if (!allowed(req)) {
		res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Site statistics"' });
		return res.end('Password needed');
	}
	const path = new URL(req.url ?? '/', 'http://localhost').pathname.replace(/\/$/, '');
	if (path === '/health') return res.end('ok');
	return stats.handle(req, res, path, '');
}).listen(port, () => console.log(`Site statistics on port ${port}`));

// Keep the archive growing even when nobody opens the page: now, then every six hours.
const refresh = () => stats.refresh().catch((error) => console.error('refresh failed:', error.message));
refresh();
setInterval(refresh, 6 * 60 * 60 * 1000);

// As the container's first process, Node has to end itself when Docker stops it.
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => process.exit(0));
