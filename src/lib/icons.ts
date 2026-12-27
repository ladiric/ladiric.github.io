// Neutral outline icons for expertise groups, tool categories and positions, chosen by name in cv.json
// ("icon": "layers"). The SVGs are Lucide icons (ISC licence, see src/icons/lucide/LICENSE).
const files = import.meta.glob('../icons/lucide/*.svg', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const icons = new Map(Object.entries(files).map(([path, svg]) => [path.split('/').pop()!.replace(/\.svg$/, ''), svg.trim()]));

/** The SVG markup of an icon, or undefined when none is set. An unknown name fails the build. */
export function iconSvg(name: string | undefined): string | undefined {
	if (!name) return undefined;
	const svg = icons.get(name);
	if (!svg) throw new Error(`Unknown icon "${name}": add src/icons/lucide/${name}.svg (from lucide.dev)`);
	return svg;
}
