// The PDF CV of a view: its content (the same selection as the page) and the PDF itself, made by Typst
// from tools/pdf/cv.typ. Used by src/pages/[...path]/cv.pdf.ts, in `astro dev` and in the static build alike.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { defaultLanguage, formatUpdated, pdfDownloadName, pdfPath, profileFor, ui, viewLabel, viewPath, type View } from './cv';

/** A Lucide icon's name, if the site has its file (src/icons/lucide), for the template to draw; else ''. */
const lucide = (name: string | undefined) => (name && fs.existsSync(path.join(process.cwd(), 'src/icons/lucide', `${name}.svg`)) ? name : '');

/** What the PDF shows for a view, as plain data for the Typst template. It follows the page: the same
 * sections in the same order, under the same names, and in each role the lines the page shows before its
 * "N more" links. A position view details its relevant roles and lists the others by title and dates. */
export function pdfContent(view: View, lang: string = defaultLanguage) {
	const p = profileFor(view, lang);
	const u = ui(lang);
	const isHome = view.path === '/';
	const label = viewLabel(view, lang);
	const linkedin = p.linkedin?.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
	const texts = (list: { text: string }[]) => list.map((b) => b.text);

	type Role = (typeof p.employers)[number]['roles'][number];
	const role = (r: Role) => {
		const detailed = isHome || r.highlighted;
		const shown = detailed && Boolean(r.summary || r.responsibilities.length || r.highlights.length || r.assignments.length);
		return {
			// "Held in parallel with …", as the site's tooltip on the role, for every role it applies to.
			parallel: r.parallelNote ?? '',
			// A role shown by its heading only links to its card on this view's page.
			link: shown ? '' : `https://ladiric.me${viewPath(view, lang)}#role-${r.id}`,
			title: r.title,
			company: r.company,
			location: r.location,
			dates: r.dates,
			description: detailed ? (r.summary ?? '') : '',
			responsibilities: detailed ? texts(r.responsibilities) : [],
			achievements: detailed ? texts(r.highlights) : [],
			// Client assignments, after the role's own lines, as on the site: each with its project, dates, role,
			// client and location; its lines when the full CV or a relevant one in a position view.
			assignments: detailed
				? r.assignments.map((a) => {
						const open = isHome || a.highlighted;
						return {
							project: a.project,
							dates: a.dates,
							sub: [a.role, a.client, a.location].filter(Boolean).join(' · '),
							summary: open ? (a.summary ?? '') : '',
							description: open ? (a.roleSummary ?? '') : '',
							responsibilities: open ? texts(a.responsibilities) : [],
							achievements: open ? texts(a.highlights) : [],
						};
					})
				: [],
		};
	};
	const short = (r: { title: string; organisation: string; dates: string }) => ({ title: `${r.title} — ${r.organisation}`, dates: r.dates });

	// An entry with the details its card shows on the site (internship, volunteering): labelled parts, in order.
	type Brief = (typeof p.volunteering)[number];
	const card = (r: Brief) => ({
		title: r.title,
		place: [r.organisation, r.location].filter(Boolean).join(' · '),
		dates: r.dates,
		parts: [
			...(r.summary ? [{ label: u('roleDescription'), text: r.summary, items: [] as string[] }] : []),
			...(r.responsibilities.length ? [{ label: u('keyResponsibilities'), text: '', items: texts(r.responsibilities) }] : []),
			...(r.highlights.length ? [{ label: u('keyAchievements'), text: '', items: texts(r.highlights) }] : []),
		],
	});

	// Expertise & Skills and Tools & Technologies by category: in a position view only what is relevant to
	// it, as the page shows them before "N more".
	// A position view keeps the categories relevant to it, each with its relevant skills first and then its
	// other skills, up to six, so a category never stands on a single word.
	const expertise = p.expertise
		.filter((g) => isHome || g.skills.some((x) => x.highlighted))
		.map((g) => {
			const skills = isHome ? g.skills : [...g.skills.filter((x) => x.highlighted), ...g.skills.filter((x) => !x.highlighted)];
			const count = isHome ? skills.length : Math.max(6, g.skills.filter((x) => x.highlighted).length);
			return { group: g.name, icon: lucide(g.icon), items: skills.slice(0, count).map((x) => x.label) };
		})
		.filter((g) => g.items.length > 0);
	const tools = p.skillGroups
		.map((g) => ({ group: g.name, icon: lucide(g.icon), items: g.items.filter((x) => isHome || x.highlighted).map((x) => x.name) }))
		.filter((g) => g.items.length > 0);

	// Each with its icon in tools/pdf/icons.
	const contact = [
		{ text: p.location, icon: 'map-pin' },
		...(linkedin ? [{ text: linkedin, url: `https://www.${linkedin}`, icon: 'linkedin' }] : []),
		{ text: 'ladiric.me', url: 'https://ladiric.me', icon: 'globe' },
	];

	return {
		title: pdfDownloadName(view, lang).replace(/\.pdf$/, ''),
		lang,
		// The template's own words (section names, labels, footer), in this language.
		t: Object.fromEntries(
			['summary', 'experience', 'earlier', 'education', 'trainings', 'volunteering', 'languages', 'expertise', 'tools', 'hobbies', 'roleDescription', 'keyResponsibilities', 'keyAchievements', 'clientAssignments', 'seeDetails', 'continued'].map((k) => [k, u(k)]),
		),
		// "Page {n} of {x}" and "Last updated {x}", split where the numbers and the date go.
		pageOf: u('pageOf', { n: 999001, x: '999002' }).split(/999001|999002/),
		lastUpdated: u('lastUpdated', { x: formatUpdated('long', lang) }),
		name: p.name,
		// On page 1 only, under the name (and the position); the running header leaves it out.
		headline: p.headline,
		// A position CV names its position on page 1, before the headline.
		position: isHome ? '' : label,
		contact,
		// Running header for pages 2 and on, left side: the name, and the position in a position CV. The right
		// side shows the public links (no phone or email).
		header: isHome ? p.name : `${p.name} · ${label}`,
		summaryTitle: isHome ? u('summary') : u('summaryFor', { x: label }),
		summary: p.summary,
		// Each employer with its whole tenure (Electrolux's companies count as one group), then its roles.
		employers: p.employers.map((e) => {
			const from = Math.min(...e.roles.map((r) => r.startYear));
			const ongoing = e.roles.some((r) => r.ongoing);
			const to = ongoing ? u('present') : String(Math.max(...e.roles.map((r) => r.endYear)));
			return { name: e.name, dates: !ongoing && from === Number(to) ? to : `${from} – ${to}`, roles: e.roles.map(role) };
		}),
		earlier: p.brief.map(short),
		// Each qualification with its card's details (Major, Thesis, Key subjects), followed by the practice done
		// as part of it (an internship) as an entry of its own, with its details.
		education: p.education.flatMap((e) => [
			{
				title: e.qualification,
				place: e.institution,
				dates: e.dates,
				parts: [
					...(e.note ? [{ label: u('major'), text: e.note, items: [] as string[] }] : []),
					...(e.thesis ? [{ label: u('thesis'), text: e.thesis, items: [] as string[] }] : []),
					...(e.subjects.length ? [{ label: u('keySubjects'), text: e.subjects.join(', '), items: [] as string[] }] : []),
				],
			},
			...e.practice.map(card),
		]),
		// The page lists every training, the relevant ones first; with none relevant, all of them.
		trainings: (isHome || !p.trainings.some((x) => x.highlighted) ? p.trainings : p.trainings.filter((x) => x.highlighted)).map((x) => x.name),
		volunteering: p.volunteering.map(card),
		languages: p.languages.map((l) => ({ language: l.language, level: `${l.level}${l.codes.length ? ` (${l.codes.join(', ')})` : ''}` })),
		expertise,
		tools,
		hobbies: p.hobbies.filter((h) => isHome || h.highlighted).map((h) => ({ name: h.name, icon: lucide(h.icon), summary: h.summary ?? '' })),
	};
}

/** True when Typst can be run here. */
export const hasTypst = () => {
	const run = spawnSync('typst', ['--version']);
	return !run.error && run.status === 0;
};

/** The view's PDF CV, made by Typst with the fonts that ship in tools/pdf/fonts. */
export function pdfFor(view: View, lang: string = defaultLanguage): Buffer {
	const root = process.cwd();
	const run = spawnSync(
		'typst',
		[
			'compile',
			'--root',
			root,
			'--font-path',
			path.join(root, 'tools/pdf/fonts'),
			'--ignore-system-fonts',
			'--input',
			`data=${JSON.stringify(pdfContent(view, lang))}`,
			path.join(root, 'tools/pdf/cv.typ'),
			'-',
		],
		{ maxBuffer: 32 * 1024 * 1024 },
	);
	if (run.error || run.status !== 0) throw new Error(`Typst could not make ${pdfPath(view, lang)}: ${run.error ?? run.stderr}`);
	return withCreator(run.stdout, 'https://ladiric.me');
}

/** Sets the PDF's Creator, which Typst always fills with its own name and has no setting for. It appends an
 * incremental update (new copies of the Info dictionary and the XMP metadata, a cross-reference section for
 * them and a trailer pointing back to the original), so nothing Typst wrote is moved or rewritten. If the
 * file is not laid out as expected, it comes back unchanged. */
function withCreator(pdf: Buffer, creator: string): Buffer {
	const text = pdf.toString('latin1');
	const trailer = text.slice(text.lastIndexOf('trailer'));
	const prev = trailer.match(/startxref\s+(\d+)/)?.[1];
	const size = trailer.match(/\/Size (\d+)/)?.[1];
	const root = trailer.match(/\/Root (\d+ 0 R)/)?.[1];
	const info = trailer.match(/\/Info (\d+) 0 R/)?.[1];
	const id = trailer.match(/\/ID (\[[^\]]*\])/)?.[1];
	if (!prev || !size || !root || !info) return pdf;

	const object = (n: string) => {
		const start = text.lastIndexOf(`\n${n} 0 obj`);
		return start < 0 ? null : text.slice(start + 1, text.indexOf('endobj', start) + 'endobj'.length);
	};
	const literal = `(${creator.replace(/[\\()]/g, '\\$&')})`;
	const updated: [string, string][] = [];

	const infoObject = object(info);
	if (!infoObject?.includes('/Creator')) return pdf;
	updated.push([info, infoObject.replace(/\/Creator (\((?:\\.|[^\\)])*\)|<[^>]*>)/, `/Creator ${literal}`)]);

	// The XMP copy (CreatorTool), which some viewers show instead. Typst writes it uncompressed.
	const metadata = text.match(/\n(\d+) 0 obj\s*<<[^>]*\/Type \/Metadata/)?.[1];
	const metadataObject = metadata ? object(metadata) : null;
	if (metadata && metadataObject && !metadataObject.includes('/Filter')) {
		const head = metadataObject.slice(0, metadataObject.indexOf('stream'));
		const body = metadataObject.slice(head.length + 'stream\n'.length, metadataObject.lastIndexOf('\nendstream'));
		const xml = Buffer.from(Buffer.from(body, 'latin1').toString('utf8').replace(/<xmp:CreatorTool>[^<]*</, `<xmp:CreatorTool>${creator}<`), 'utf8');
		const xmlText = xml.toString('latin1');
		updated.push([metadata, `${head.replace(/\/Length \d+/, `/Length ${xml.length}`)}stream\n${xmlText}\nendstream\nendobj`]);
	}

	let out = text.endsWith('\n') ? text : `${text}\n`;
	const offsets: [string, number][] = [];
	for (const [n, body] of updated) {
		offsets.push([n, Buffer.byteLength(out, 'latin1')]);
		out += `${body}\n`;
	}
	const xref = Buffer.byteLength(out, 'latin1');
	out += 'xref\n' + offsets.map(([n, at]) => `${n} 1\n${String(at).padStart(10, '0')} 00000 n\r\n`).join('');
	out += `trailer\n<<\n  /Size ${size}\n  /Root ${root}\n  /Info ${info} 0 R\n${id ? `  /ID ${id}\n` : ''}  /Prev ${prev}\n>>\nstartxref\n${xref}\n%%EOF`;
	return Buffer.from(out, 'latin1');
}
