// The site's own texts in the browser: the page carries them, in its language, as JSON in
// <script type="application/json" data-ui-texts> (see CvPage.astro), so scripts can show the same words.
let table: Record<string, string> | undefined;

/** Interface text `key`, with {n} and {x} filled in; "plural|singular" texts use the singular for 1. */
export function uiText(key: string, vars: { n?: number; x?: string } = {}): string {
	table ??= JSON.parse(document.querySelector('script[data-ui-texts]')?.textContent || '{}') as Record<string, string>;
	const [many, one] = (table[key] ?? key).split('|');
	return (vars.n === 1 && one ? one : many).replace(/\{n\}/g, String(vars.n ?? '')).replace(/\{x\}/g, vars.x ?? '');
}
