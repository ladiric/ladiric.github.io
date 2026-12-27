// Each view's PDF CV next to its page, in every language: /en/cv.pdf, /hu/plm-manager/cv.pdf. Made by Typst
// from the same selection as the page (src/lib/pdf.ts).
// `astro dev` makes it on request; the static build writes one cv.pdf per view into its folder in dist/.
//
// Without Typst a local build leaves the PDFs out with a warning; on the build server (CI) that fails
// the build instead, so the site never goes out without them.
import type { APIRoute, GetStaticPaths } from 'astro';
import { languages, viewPath, views, type View } from '../../lib/cv';
import { hasTypst, pdfFor } from '../../lib/pdf';

export const getStaticPaths = (() => {
	if (!hasTypst()) {
		const message = '[pdf] Typst is not installed, so the PDF CVs are left out (https://typst.app).';
		if (process.env.CI) throw new Error(message);
		console.warn(message);
		return [];
	}
	return languages.flatMap((lang) => views.map((view) => ({ params: { path: viewPath(view, lang).replace(/^\/|\/$/g, '') }, props: { view, lang } })));
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
	new Response(new Uint8Array(pdfFor((props as { view: View }).view, (props as { lang: string }).lang)), { headers: { 'Content-Type': 'application/pdf' } });
