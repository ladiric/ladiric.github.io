// /sitemap.xml: every public page (the CV, its position views, contact and privacy; not the error page),
// with the CV's last update. robots.txt points search engines here.
import type { APIRoute } from 'astro';
import { languages, lastUpdated, pagePath } from '../lib/cv';
import { SITE, sitemapPages } from '../lib/seo';

export const GET: APIRoute = () => {
	const urls = sitemapPages(pagePath, languages)
		.map((page) => `  <url>\n    <loc>${new URL(page, SITE).href}</loc>\n    <lastmod>${lastUpdated}</lastmod>\n  </url>`)
		.join('\n');
	return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
		headers: { 'Content-Type': 'application/xml' },
	});
};
