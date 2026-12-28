// The site statistics dashboard on the dev server (`npm run dev`, then /__stats), with the read-only token from
// .env (CF_ACCOUNT_ID, CF_STATS_TOKEN), which never leaves this computer. The dashboard itself is server.mjs; the
// same page runs at home in a container (README.md in this folder). A Vite plugin applied during `serve`:
// nothing of it reaches the build.
import { loadEnv } from 'vite';
import { createStats } from './server.mjs';

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/** @returns {import('vite').Plugin} */
export function cvStats() {
	return {
		name: 'cv-stats',
		apply: 'serve',
		configureServer(server) {
			// .env is read on every request, so a token added there works without restarting the dev server.
			const stats = createStats({ env: () => loadEnv('development', server.config.root, '') });
			server.middlewares.use(async (req, res, next) => {
				if (!req.url?.startsWith('/__stats')) return next();
				if (!LOOPBACK.has(req.socket.remoteAddress ?? '')) {
					res.statusCode = 403;
					return res.end('The stats page only answers on this computer.');
				}
				const path = new URL(req.url, 'http://localhost').pathname.replace(/^\/__stats/, '').replace(/\/$/, '');
				return stats.handle(req, res, path, '/__stats');
			});
		},
	};
}
