// What search engines and link previews get: page descriptions, the share image and the structured data
// (schema.org) of the CV pages. Only public facts: no email, phone or private details.
import { lastUpdated, profileFor, ui, viewLabel, viewPath, views, type View } from './cv';

export const SITE = 'https://ladiric.me';

/** The share image (src/pages/og.png.ts): 1200 × 630. */
export const shareImage = { href: '/og.png', width: 1200, height: 630 };

/** About 155 characters at most, cut at a word, as search results show. */
const clip = (text: string, max = 155) => {
	const t = text.replace(/\s+/g, ' ').trim();
	if (t.length <= max) return t;
	const cut = t.slice(0, max - 1);
	return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:.\s]+$/, '')}…`;
};

/** A page title, the same on every page: "Contact · Richárd Ládi"; a CV page "CV · Richárd Ládi", a position
 * view with the position after it: "CV · Richárd Ládi (PLM Manager)". */
export function cvTitle(view: View, lang: string) {
	const name = profileFor(view, lang).name;
	return `${ui(lang)('cvTitle')} · ${name}${view.path === '/' ? '' : ` (${viewLabel(view, lang)})`}`;
}

/** A CV page's description: its summary's first sentence after who and where, so each view has its own. */
export function cvDescription(view: View, lang: string) {
	const p = profileFor(view, lang);
	const first = p.summary.replace(/<[^>]+>/g, '').match(/^.*?[.!?](\s|$)/)?.[0] ?? p.summary;
	const lead = view.path === '/' ? `${p.name}, ${p.location}.` : `${p.name} for a ${viewLabel(view, lang)} role.`;
	return clip(`${lead} ${first}`);
}

/** schema.org data of a CV page: a profile page about a person, with their public facts. */
export function cvStructuredData(view: View, lang: string) {
	const p = profileFor(view, lang);
	const url = new URL(viewPath(view, lang), SITE).href;
	const person = {
		'@type': 'Person',
		'@id': `${SITE}/#person`,
		name: p.name,
		url: `${SITE}/`,
		jobTitle: p.headline,
		description: p.summary.replace(/<[^>]+>/g, ''),
		address: { '@type': 'PostalAddress', addressLocality: p.location.split(',')[0].trim(), addressCountry: p.location.split(',').pop()!.trim() },
		...(p.linkedin ? { sameAs: [p.linkedin] } : {}),
		knowsLanguage: p.languages.map((l) => l.language),
	};
	return {
		'@context': 'https://schema.org',
		'@type': 'ProfilePage',
		url,
		name: cvTitle(view, lang),
		inLanguage: lang,
		// Google wants a full date and time here (a plain date fails its Rich Results Test).
		dateModified: `${lastUpdated}T00:00:00Z`,
		mainEntity: person,
	};
}

/** Every page to list in the sitemap: the CV and its position views, contact and privacy. */
export const sitemapPages = (pagePath: (page: string, lang: string) => string, languages: string[]) =>
	languages.flatMap((lang) => [...views.map((v) => viewPath(v, lang)), pagePath('/contact/', lang), pagePath('/privacy/', lang)]);
