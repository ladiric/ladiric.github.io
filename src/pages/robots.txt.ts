// /robots.txt: everything may be crawled; the sitemap lists the pages.
import type { APIRoute } from 'astro';
import { SITE } from '../lib/seo';

export const GET: APIRoute = () => new Response(`User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`, { headers: { 'Content-Type': 'text/plain' } });
