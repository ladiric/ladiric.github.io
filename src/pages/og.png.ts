// The share image at /og.png (og:image): the name, headline and location from the CV, made by Typst from
// tools/og/og.typ with the PDF's fonts. Like the PDFs: without Typst a local build leaves it out with a
// warning, and the build server (CI) fails instead.
import type { APIRoute } from 'astro';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { profileFor, views } from '../lib/cv';
import { hasTypst } from '../lib/pdf';

export const GET: APIRoute = () => {
	if (!hasTypst()) {
		const message = '[og] Typst is not installed, so the share image /og.png is left out (https://typst.app).';
		if (process.env.CI) throw new Error(message);
		console.warn(message);
		return new Response(null, { status: 404 });
	}
	const p = profileFor(views[0]);
	const root = process.cwd();
	const run = spawnSync(
		'typst',
		[
			'compile',
			'--root', root,
			'--font-path', path.join(root, 'tools/pdf/fonts'),
			'--ignore-system-fonts',
			'--format', 'png',
			'--ppi', '144',
			'--input', `data=${JSON.stringify({ name: p.name, headline: p.headline, location: p.location })}`,
			path.join(root, 'tools/og/og.typ'),
			'-',
		],
		{ maxBuffer: 16 * 1024 * 1024 },
	);
	if (run.error || run.status !== 0) throw new Error(`Typst could not make /og.png: ${run.error ?? run.stderr}`);
	return new Response(new Uint8Array(run.stdout), { headers: { 'Content-Type': 'image/png' } });
};
