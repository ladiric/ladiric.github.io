// A local editor for src/data/cv.json, served by the dev server only (`npm run dev`, then /__edit).
// It is a Vite plugin applied during `serve`: nothing of it reaches `astro build` or the published site.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../../', import.meta.url);
const CV = new URL('src/data/cv.json', ROOT);
const SCHEMA = new URL('src/data/cv.schema.json', ROOT);
const PAGE = new URL('index.html', import.meta.url);
// The last few saved versions, in case a save needs undoing. Ignored by git.
const BACKUPS = new URL('.cv-backups/', ROOT);
const KEEP_BACKUPS = 30;

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/** @returns {import('vite').Plugin} */
export function cvEditor() {
	return {
		name: 'cv-editor',
		apply: 'serve',
		configureServer(server) {
			server.middlewares.use(async (req, res, next) => {
				if (!req.url?.startsWith('/__edit')) return next();
				// Even if the dev server is started with --host, only this computer may edit.
				if (!LOOPBACK.has(req.socket.remoteAddress ?? '')) {
					res.statusCode = 403;
					return res.end('The CV editor only answers on this computer.');
				}
				const path = new URL(req.url, 'http://localhost').pathname.replace(/\/$/, '');
				try {
					if (path === '/__edit' && req.method === 'GET') return send(res, 200, await readFile(PAGE), 'text/html');
					if (path === '/__edit/api/schema' && req.method === 'GET') return send(res, 200, await readFile(SCHEMA), 'application/json');
					if (path === '/__edit/api/cv' && req.method === 'GET') {
						const file = await readFile(CV);
						res.setHeader('X-CV-Version', version(file));
						return send(res, 200, file, 'application/json');
					}
					if (path === '/__edit/api/cv' && req.method === 'PUT') {
						// Only a save based on the file as it is now: a tab opened before the file changed (another tab's
						// save, or an edit made outside the editor) would otherwise write its old copy back over it.
						if (req.headers['x-cv-version'] !== version(await readFile(CV))) {
							return json(res, 409, {
								error: 'The CV file has changed since this editor was opened, so saving would overwrite those changes. Copy any edits you need, then reload the editor.',
							});
						}
						let doc;
						try {
							doc = JSON.parse(await body(req));
						} catch {
							return json(res, 400, { error: 'The editor sent something that is not JSON.' });
						}
						// The same check the site build runs: schema plus references. Loaded fresh each time, so a
						// schema or rule changed since the dev server started is the one that applies.
						forget(server, ['src/lib/cv-check.ts', 'src/data/cv.schema.json']);
						const { check } = await server.ssrLoadModule('/src/lib/cv-check.ts');
						try {
							check(doc, JSON.parse(await readFile(SCHEMA, 'utf8')));
						} catch (error) {
							return json(res, 422, { error: String(error instanceof Error ? error.message : error) });
						}
						await backup();
						// Every save is an update: the site's footer and the PDFs show this date.
						doc.meta.updated = new Date().toLocaleDateString('sv-SE');
						// Same layout as before: two-space indent, non-ASCII kept as is, final newline.
						const tmp = new URL('cv.json.tmp', CV);
						await writeFile(tmp, `${JSON.stringify(doc, null, 2)}\n`);
						await rename(tmp, CV);
						return json(res, 200, { ok: true, version: version(await readFile(CV)) });
					}
					return json(res, 404, { error: 'Not found' });
				} catch (error) {
					return json(res, 500, { error: String(error instanceof Error ? error.message : error) });
				}
			});
		},
	};
}

// Drop cached copies of these project files from every module graph the dev server keeps.
function forget(server, files) {
	const graphs = [server.moduleGraph, ...Object.values(server.environments ?? {}).map((e) => e.moduleGraph)].filter(Boolean);
	for (const file of files) {
		const path = fileURLToPath(new URL(file, ROOT));
		for (const graph of graphs) for (const mod of graph.getModulesByFile?.(path) ?? []) graph.invalidateModule(mod);
	}
}

/** A fingerprint of the file's contents, which the editor sends back with each save. */
const version = (file) => createHash('sha256').update(file).digest('hex');

async function backup() {
	await mkdir(BACKUPS, { recursive: true });
	const stamp = new Date().toISOString().replace(/[:.]/g, '-');
	await writeFile(new URL(`cv-${stamp}.json`, BACKUPS), await readFile(CV));
	const old = (await readdir(BACKUPS)).filter((f) => f.startsWith('cv-')).sort();
	for (const f of old.slice(0, Math.max(0, old.length - KEEP_BACKUPS))) await unlink(new URL(f, BACKUPS));
}

function body(req) {
	return new Promise((resolve, reject) => {
		const chunks = [];
		req.on('data', (c) => chunks.push(c));
		req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
		req.on('error', reject);
	});
}

function send(res, status, data, type) {
	res.statusCode = status;
	res.setHeader('Content-Type', `${type}; charset=utf-8`);
	res.setHeader('Cache-Control', 'no-store');
	res.end(data);
}

const json = (res, status, value) => send(res, status, JSON.stringify(value), 'application/json');
