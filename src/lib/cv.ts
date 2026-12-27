// Loads src/data/cv.json at build time, checks it, and shapes it for each view.
//
// Nothing is filtered out by a view: items that share a tag with the view are
// highlighted, everything else is still shown, dimmed. Items marked
// "visibility": "private" never leave this module.
import raw from '../data/cv.json';
import schema from '../data/cv.schema.json';
import {
	check,
	sameTool,
	toolBase,
	type Achievement,
	type Assignment,
	type Company,
	type CvDocument,
	type LocalizedText,
	type Responsibility,
	type Role,
	type Tagged,
	type VariantKey,
	type View,
	type Visibility,
} from './cv-check';

const cv = check(raw);
const tagLabel = new Map(cv.tags.map((x) => [x.id, x.label]));

// Tools take part in the #skill search like tags. A tool named like a tag, with or without its vendor
// ("Java", "Siemens Teamcenter" for the tag Teamcenter), shares the tag's id, so the two find the same lines;
// any other tool gets an id of its own, from its name without brackets.
const tagByLabel = new Map(cv.tags.map((x) => [(typeof x.label === 'string' ? x.label : x.label.en).toLowerCase(), x.id]));
const toolId = (name: string) => {
	const base = toolBase(name).toLowerCase();
	return tagByLabel.get(base) ?? tagByLabel.get(base.replace(/^\S+\s+/, '')) ?? `tool-${base.replace(/[^a-z0-9]+/g, '-')}`;
};

// Every tool named on public parts of an item, nested ones included, in the order they appear.
function publicTools(item: unknown): string[] {
	const found: string[] = [];
	const walk = (node: unknown) => {
		if (Array.isArray(node)) return node.forEach(walk);
		if (!node || typeof node !== 'object') return;
		const o = node as Record<string, unknown>;
		if (o.visibility === 'private') return;
		for (const [k, v] of Object.entries(o)) {
			if (k === 'tools' && Array.isArray(v)) v.forEach((x) => found.some((y) => sameTool(y, String(x))) || found.push(String(x)));
			else if (typeof v === 'object') walk(v);
		}
	};
	walk(item);
	return found;
}

// A line's search ids: its skill tags and the ids of the tools named on it.
// An item's skills and tools as one list of ids, for search and for views.
const idsOf = (x: { tags?: string[]; tools?: string[] }) => [...(x.tags ?? []), ...(x.tools ?? []).map(toolId)];
const lineTags = (x: { tags?: string[]; tools?: string[] }) => idsOf(x).join(' ');
export type { View };
export const views = cv.views;
export const defaultLanguage = cv.meta.defaultLanguage;
export const languages = cv.meta.languages;

/** A text in one language: its translation if written, otherwise English (see LocalizedText in the schema). */
export const resolve = (value: LocalizedText, lang: string): string =>
	(typeof value === 'string' ? value : (value[lang] || value[defaultLanguage] || value.en)).replace(/\s+/g, ' ').trim();

// Untranslated public texts, reported once per build so a missing translation is easy to find (the site shows
// English for it meanwhile). The schema says which fields are LocalizedText.
{
	type Node = { $ref?: string; properties?: Record<string, Node>; items?: Node; additionalProperties?: Node | boolean };
	const defs = (schema as { $defs: Record<string, Node> }).$defs;
	const LOCALIZED = '#/$defs/LocalizedText';
	const deref = (node: Node | undefined): Node => {
		let n = node ?? {};
		while (n.$ref && n.$ref !== LOCALIZED) n = defs[n.$ref.split('/').pop()!];
		return n;
	};
	const missing = new Map<string, string[]>(languages.filter((l) => l !== defaultLanguage).map((l) => [l, []]));
	const walk = (node: unknown, shape: Node, path: string) => {
		if (Array.isArray(node)) return node.forEach((x, i) => visit(x, deref(shape).items, `${path}[${i}]`));
		if (!node || typeof node !== 'object' || (node as { visibility?: string }).visibility === 'private') return;
		const { properties = {}, additionalProperties } = deref(shape);
		for (const [k, v] of Object.entries(node)) visit(v, properties[k] ?? (typeof additionalProperties === 'object' ? additionalProperties : undefined), `${path}.${k}`);
	};
	const visit = (value: unknown, shape: Node | undefined, path: string) => {
		if (shape?.$ref !== LOCALIZED) return walk(value, shape ?? {}, path);
		for (const [lang, list] of missing) if (typeof value === 'string' || !(value as Record<string, string>)[lang]) list.push(path);
	};
	walk(cv, schema as Node, 'cv');
	const reported = globalThis as { __cvMissingReported?: boolean };
	if (!reported.__cvMissingReported)
		for (const [lang, list] of missing)
			if (list.length) console.warn(`[i18n] ${list.length} texts have no ${lang} translation yet (English shows instead), e.g. ${list.slice(0, 3).join(', ')}`);
	reported.__cvMissingReported = true;
}

// ---------- the site's own texts (cv.json "interface") ----------
const interfaceTexts = new Map((cv.interface ?? []).map((x) => [x.id, x.text]));
/**
 * The site's own text `key` in `lang`, with {n} and {x} filled in. A text with a count may hold two forms,
 * "plural|singular": the singular is used for 1.
 */
export const ui = (lang: string) => (key: string, vars: { n?: number; x?: string } = {}) => {
	const value = interfaceTexts.get(key);
	if (value === undefined) throw new Error(`cv.json: add "${key}" to "interface"`);
	const [many, one] = resolve(value, lang).split('|');
	return (vars.n === 1 && one ? one : many).replace(/\{n\}/g, String(vars.n ?? '')).replace(/\{x\}/g, vars.x ?? '');
};
/** Every interface text in one language, for the page's scripts. */
export const uiTable = (lang: string) => Object.fromEntries([...interfaceTexts].map(([k, v]) => [k, resolve(v, lang)]));

const isPublic = (x: { visibility?: Visibility }) => x.visibility !== 'private';

// Dates in each language's own way: "Jan 2020 – Present" in English, "2020. jan. – jelenleg" in Hungarian.
const LOCALE: Record<string, string> = { en: 'en-US', hu: 'hu-HU', sv: 'sv-SE' };
export const localeOf = (lang: string) => LOCALE[lang] ?? lang;
// Languages that write the year first ("2005. jún."), so a range within one year names it at the start.
const YEAR_FIRST = new Set(['hu']);
const dates = (lang: string) => {
	const monthYear = new Intl.DateTimeFormat(localeOf(lang), { month: 'short', year: 'numeric', timeZone: 'UTC' });
	const month = new Intl.DateTimeFormat(localeOf(lang), { month: 'short', timeZone: 'UTC' });
	const at = (value: string) => new Date(Date.UTC(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1));
	const date = (value: string): string => {
		if (value === 'present') return ui(lang)('present');
		return value.length > 4 ? monthYear.format(at(value)) : value.slice(0, 4);
	};
	const range = (start: string, end: string) => {
		if (start === end) return date(start);
		// Within one year, the year is said once: "Jun – Jul 2005", "2005. jún. – júl.".
		if (start.length > 4 && end.length > 4 && start.slice(0, 4) === end.slice(0, 4))
			return YEAR_FIRST.has(lang) ? `${date(start)} – ${month.format(at(end))}` : `${month.format(at(start))} – ${date(end)}`;
		return `${date(start)} – ${date(end)}`;
	};
	return { date, range };
};

// A month as a fraction of the year: where it starts and where it ends.
const monthStart = (value: string) => Number(value.slice(0, 4)) + (Number(value.slice(5, 7) || 1) - 1) / 12;
const monthEnd = (value: string) => Number(value.slice(0, 4)) + Number(value.slice(5, 7) || 12) / 12;

const yearOf = (value: string) => (value === 'present' ? new Date().getFullYear() : Number(value.slice(0, 4)));

// A role's kind, shown beside its title: interface texts kindInternship, kindVolunteering, kindFreelance.
const kindKey = (kind: string) => `kind${kind[0].toUpperCase()}${kind.slice(1)}`;

// ---------- shaping for one view ----------

/** One responsibility or achievement line, with its tags (space-separated ids) for the #skill search. */
export interface Bullet {
	text: string;
	tags: string;
}

export interface AssignmentView {
	id: string;
	project: string;
	role: string;
	/** The client's public name: an unnamed client shows its description instead. */
	client: string;
	clientUrl?: string;
	clientLinkedin?: string;
	clientContext?: string;
	clientLogo?: string;
	location?: string;
	dates: string;
	summary?: string;
	roleSummary?: string;
	responsibilities: Bullet[];
	responsibilitiesMore: Bullet[];
	highlighted: boolean;
	highlights: Bullet[];
	more: Bullet[];
}

export interface RoleView {
	id: string;
	/** Every public tag across the role, for the tag search. */
	tags: string[];
	/** Search ids of the tools used throughout the role. */
	roleTools: string[];
	/** Calendar years, for the year rail. */
	startYear: number;
	endYear: number;
	/** Still running: its end year is the current one, wherever the page is read. */
	ongoing: boolean;
	/** Separate stretches, as fractional years [start, end], for the year rail. */
	parts?: [number, number][];
	title: string;
	/** The company the role was held at (a subsidiary where there is one). */
	company: string;
	companyUrl?: string;
	companyLinkedin?: string;
	companyContext?: string;
	companyLogo?: string;
	summary?: string;
	responsibilities: Bullet[];
	responsibilitiesMore: Bullet[];
	kind?: string;
	location: string;
	dates: string;
	/** Shown as a tooltip on the parallel-role icon. */
	parallelNote?: string;
	/** Ids of the roles held in parallel, both ways round. */
	parallelIds: string[];
	/** The role's tools, grouped under the Tools section's categories, in that section's order. */
	tools: { group: string; items: { name: string; id: string }[] }[];
	/** The role's skills (tags in a public expertise group), grouped like the Expertise section. */
	expertise: { group: string; items: { name: string; id: string }[] }[];
	showTools: boolean;
	showExpertise: boolean;
	highlighted: boolean;
	highlights: Bullet[];
	more: Bullet[];
	/** Client assignments, for consulting roles. */
	assignments: AssignmentView[];
}

export interface EmployerView {
	logo?: string;
	name: string;
	url?: string;
	linkedin?: string;
	context?: string;
	highlighted: boolean;
	roles: RoleView[];
}

/** Score of a tagged item against a view: matching tags, or 1 when the view highlights everything. */
// The skills a view highlights: its own tags plus every skill of the expertise groups it names.
function wantedBy(view: View) {
	const groups = new Map((cv.expertiseGroups ?? []).map((g) => [g.id, g]));
	return new Set([...view.tags, ...(view.groups ?? []).flatMap((id) => groups.get(id)?.skills ?? []), ...(view.tools ?? []).map(toolId)]);
}

// Every tag carried by public parts of an item, nested ones included (a role's responsibilities,
// achievements and assignments). Private parts never count, so their tags never reach the page.
function publicTags(item: unknown): string[] {
	const found = new Set<string>();
	const walk = (node: unknown) => {
		if (Array.isArray(node)) return node.forEach(walk);
		if (!node || typeof node !== 'object') return;
		const o = node as Record<string, unknown>;
		if (o.visibility === 'private') return;
		for (const [k, v] of Object.entries(o)) {
			if ((k === 'tags' || k === 'skills') && Array.isArray(v)) v.forEach((x) => found.add(String(x)));
			else if (typeof v === 'object') walk(v);
		}
	};
	walk(item);
	return [...found];
}

function scoreFor(view: View) {
	const wanted = wantedBy(view);
	return (tags: string[] | undefined) => (wanted.size === 0 ? 1 : (tags ?? []).filter((tag) => wanted.has(tag)).length);
}

export function profileFor(view: View, lang: string = defaultLanguage) {
	const t = (value: LocalizedText) => resolve(value, lang);
	const u = ui(lang);
	const { date: formatDate, range: formatRange } = dates(lang);
	const score = scoreFor(view);
	const company = new Map(cv.companies.map((c) => [c.id, c]));
	const roleById = new Map(cv.roles.map((r) => [r.id, r]));

	const wording = (a: Achievement) => {
		const key = [...(view.variants ?? []), 'short' as const].find((k) => a.variants?.[k]);
		return t(key ? a.variants![key]! : a.text);
	};
	const achievementBullet = (a: Achievement): Bullet => ({
		text: wording(a),
		tags: lineTags(a),
	});

	// The company name the site may show: an unnamed client shows its description.
	const nameOf = (c: Company) => (c.publicName ? t(c.publicName) : c.name!);
	// A client kept unnamed never gets a link: the website would name it.
	// A subsidiary without its own logo shows its group's; an unnamed client never shows one.
	const logoOf = (c: Company): string | undefined =>
		c.publicName ? undefined : (c.logo ?? (c.groupId ? company.get(c.groupId)?.logo : undefined));
	const urlOf = (c: Company): string | undefined =>
		c.publicName ? undefined : (c.website ?? (c.groupId ? company.get(c.groupId)?.website : undefined));
	const linkedinOf = (c: Company): string | undefined =>
		c.publicName ? undefined : (c.linkedin ?? (c.groupId ? company.get(c.groupId)?.linkedin : undefined));

	// Everything shows when the view filters nothing (every item matches then). In a skill view the
	// matching achievements show and the rest go behind "more".
	const pick = (list: Achievement[] | undefined) => {
		const achievements = (list ?? [])
			.filter(isPublic)
			.map((a) => ({ a, s: score(idsOf(a)) }))
			.sort((x, y) => y.s - x.s || x.a.priority - y.a.priority);
		const matching = achievements.filter((x) => x.s > 0);
		// A role with no matching line keeps them all in view rather than hiding everything behind "more".
		const shown = matching.length ? matching : achievements;
		const rest = achievements.filter((x) => !shown.includes(x)).sort((x, y) => x.a.priority - y.a.priority);
		return { matching, shown, rest };
	};

	// Responsibilities by priority, cut the same way: those matching the view show, the rest go behind "more".
	const ordered = (list: Responsibility[] | undefined) => {
		const all = (list ?? [])
			.filter(isPublic)
			.map((x) => ({ x, s: score(idsOf(x)) }))
			.sort((a, b) => a.x.priority - b.x.priority);
		const bullet = ({ x }: { x: Responsibility }) => ({
			text: t(x.text),
			tags: lineTags(x),
		});
		if (!all.some((y) => y.s > 0)) return { shown: all.map(bullet), rest: [] };
		return {
			shown: all.filter((y) => y.s > 0).map(bullet),
			rest: all.filter((y) => y.s === 0).map(bullet),
		};
	};

	// Each tool sits under the first Tools section category that lists it.
	const groupTools = (names: string[]) =>
		(cv.skillGroups ?? [])
			.map((g, i) => ({ g, i }))
			.map(({ g, i }) => ({
				group: t(g.name),
				icon: g.icon,
				items: names
					.filter((n) => (cv.skillGroups ?? []).findIndex((x) => x.items.some((it) => sameTool(it.name, n))) === i)
					.map((name) => ({ name, id: toolId(name), highlighted: score([toolId(name)]) > 0 })),
			}))
			.filter((x) => x.items.length > 0);

	// Each skill sits under the first public expertise group that lists it, in that group's order.
	const publicGroups = (cv.expertiseGroups ?? []).filter(isPublic);
	const groupSkills = (ids: string[]) =>
		publicGroups
			.map((g, i) => ({
				group: t(g.name),
				icon: g.icon,
				items: g.skills
					.filter((id) => ids.includes(id) && publicGroups.findIndex((x) => x.skills.includes(id)) === i)
					.map((id) => ({ name: t(tagLabel.get(id)!), id, highlighted: score([id]) > 0 })),
			}))
			.filter((x) => x.items.length > 0);

	const shapeAssignment = (a: Assignment): AssignmentView => {
		const { matching, shown, rest } = pick(a.achievements);
		return {
			id: a.id,
			project: t(a.project),
			role: t(a.role),
			client: nameOf(company.get(a.clientId)!),
			clientUrl: urlOf(company.get(a.clientId)!),
			clientLinkedin: linkedinOf(company.get(a.clientId)!),
			clientLogo: logoOf(company.get(a.clientId)!),
			// An unnamed client shows no context: it could name the client.
			clientContext: (({ context, publicName }) => (context && !publicName ? t(context) : undefined))(company.get(a.clientId)!),
			location: a.location ? t(a.location) : undefined,
			dates: formatRange(a.start, a.end),
			summary: a.summary ? t(a.summary) : undefined,
			roleSummary: a.roleSummary ? t(a.roleSummary) : undefined,
			responsibilities: ordered(a.responsibilities).shown,
			responsibilitiesMore: ordered(a.responsibilities).rest,
			highlighted: score(idsOf(a)) > 0 || matching.length > 0 || (a.responsibilities ?? []).some((x) => isPublic(x) && score(idsOf(x)) > 0),
			highlights: shown.map((x) => achievementBullet(x.a)),
			more: rest.map((x) => achievementBullet(x.a)),
		};
	};

	const shapeRole = (r: Role): RoleView => {
		const { matching, shown, rest } = pick(r.achievements);
		const assignments = (r.assignments ?? []).filter(isPublic).map(shapeAssignment);
		// Parallel either way: named here, or naming this role.
		const parallel = [
			...((r.parallelWith ?? []).map((id) => roleById.get(id)).filter(Boolean) as Role[]),
			...cv.roles.filter((o) => o.parallelWith?.includes(r.id) && !r.parallelWith?.includes(o.id)),
		].filter(isPublic);
		const own = company.get(r.companyId)!;
		return {
			id: r.id,
			startYear: yearOf(r.start),
			endYear: yearOf(r.end),
			ongoing: r.end === 'present',
			// Month-accurate bars where whole years would hide the role: separate stretches, or a role within one year.
			parts: r.periods
				? r.periods.map((x) => [monthStart(x.start), monthEnd(x.end)] as [number, number])
				: r.end !== 'present' && yearOf(r.start) === yearOf(r.end) && r.start.length > 4
					? [[monthStart(r.start), monthEnd(r.end)]]
					: undefined,
			title: t(r.title),
			company: nameOf(own),
			companyUrl: urlOf(own),
			companyLinkedin: linkedinOf(own),
			companyContext: own.context ? t(own.context) : undefined,
			companyLogo: logoOf(own),
			summary: r.summary ? t(r.summary) : undefined,
			responsibilities: ordered(r.responsibilities).shown,
			responsibilitiesMore: ordered(r.responsibilities).rest,
			// Skill tags, plus the tools used anywhere in the role, so a #tool search finds the card.
			tags: [...new Set([...publicTags(r), ...publicTools(r).map(toolId)])],
			// Tools of the whole role (or a whole assignment): with one of them searched, every line of the card counts.
			roleTools: [...(r.tools ?? []), ...(r.assignments ?? []).filter(isPublic).flatMap((a) => a.tools ?? [])].map(toolId),
			kind: r.kind && r.kind !== 'employment' ? u(kindKey(r.kind)) : undefined,
			location: t(r.location),
			dates: r.periods ? r.periods.map((x) => formatRange(x.start, x.end)).join(' · ') : formatRange(r.start, r.end),
			parallelIds: parallel.map((p) => p.id),
			// The role's own tools and those named on its lines and assignments, in one list.
			tools: groupTools(publicTools(r)),
			expertise: groupSkills(publicTags(r)),
			showTools: r.showTools !== false,
			showExpertise: r.showExpertise !== false,
			parallelNote: parallel.length ? u('heldInParallel', { x: parallel.map((p) => t(p.title)).join(', ') }) : undefined,
			// A position view that names its roles highlights exactly those; otherwise any match counts.
			highlighted: view.roles
				? view.roles.includes(r.id)
				: score(idsOf(r)) > 0 ||
					matching.length > 0 ||
					assignments.some((a) => a.highlighted) ||
					(r.responsibilities ?? []).some((x) => isPublic(x) && score(idsOf(x)) > 0),
			highlights: shown.map((x) => achievementBullet(x.a)),
			more: rest.map((x) => achievementBullet(x.a)),
			assignments,
		};
	};

	// Full roles, grouped by top-level company (Lehel and China sit under AB Electrolux).
	const employers: EmployerView[] = [];
	for (const r of cv.roles.filter((r) => isPublic(r) && r.detail !== 'brief' && r.kind !== 'volunteering' && !r.educationId)) {
		const own = company.get(r.companyId)!;
		const top = own.groupId ? company.get(own.groupId)! : own;
		const role = shapeRole(r);
		const last = employers.at(-1);
		if (last && last.name === nameOf(top)) {
			last.roles.push(role);
			last.highlighted ||= role.highlighted;
		} else {
			employers.push({
				name: nameOf(top),
				url: urlOf(top),
				linkedin: linkedinOf(top),
				context: top.context ? t(top.context) : undefined,
				logo: logoOf(top),
				highlighted: role.highlighted,
				roles: [role],
			});
		}
	}

	// Short roles: practice done as part of a qualification goes under it in Education,
	// volunteering gets its own section, anything else stays a one-liner under Experience.
	const shortRole = (r: Role) => {
		const c = company.get(r.companyId)!;
		return {
			...shapeRole(r),
			organisation: nameOf(c),
			companyUrl: urlOf(c),
			companyLinkedin: linkedinOf(c),
			companyContext: c.context ? t(c.context) : undefined,
			companyLogo: logoOf(c),
		};
	};
	const outside = cv.roles.filter((r) => isPublic(r) && (r.detail === 'brief' || r.kind === 'volunteering') && !r.educationId);
	const volunteering = outside.filter((r) => r.kind === 'volunteering').map(shortRole);
	const brief = outside.filter((r) => r.kind !== 'volunteering').map(shortRole);
	const practiceFor = (educationId: string) => cv.roles.filter((r) => isPublic(r) && r.educationId === educationId).map(shortRole);

	const split = <T extends Tagged>(items: T[] | undefined) => {
		const visible = (items ?? [])
			.filter(isPublic)
			.map((item) => ({ item, s: score(idsOf(item as { tags?: string[]; tools?: string[] })) }));
		return [...visible.filter((x) => x.s > 0), ...visible.filter((x) => x.s === 0)].map((x) => ({
			...x.item,
			highlighted: x.s > 0,
		}));
	};

	const location = cv.identity.location;
	const linkedin = cv.identity.contacts?.find((c) => c.kind === 'linkedin' && isPublic(c))?.value;

	// What the written facts use: the tags and tools on public roles, their lines and assignments, studies,
	// trainings and public hobbies (interests are private unless set to public).
	const publicHobbies = (cv.interests ?? []).filter((h) => h.visibility === 'public');
	const usedTags = new Set([
		...publicTags(cv.roles),
		...publicTags(cv.education),
		...publicTags(cv.trainings),
		...publicHobbies.flatMap((h) => h.tags ?? []),
	]);
	const usedTools = publicTools([cv.roles, cv.education, publicHobbies]);

	return {
		name: t(cv.identity.name),
		headline: t(cv.identity.headline),
		location: location.city && location.cityVisibility !== 'private' ? `${t(location.city)}, ${t(location.country)}` : t(location.country),
		linkedin: linkedin && (linkedin.startsWith('http') ? linkedin : `https://www.${linkedin}`),
		summary: t(cv.summaries.find((s) => s.id === view.summaryId)!.text),
		employers,
		brief,
		volunteering,
		education: split(cv.education).map((e) => ({
			...e,
			practice: practiceFor(e.id),
			dates: e.start ? formatRange(e.start, e.year) : formatDate(e.year),
			qualification: t(e.qualification),
			institution: t(e.institution),
			location: e.location ? t(e.location) : undefined,
			icon: e.icon,
			startYear: yearOf(e.start ?? e.year),
			endYear: yearOf(e.year),
			note: e.note ? t(e.note) : undefined,
			thesis: e.thesis ? t(e.thesis) : undefined,
			subjects: (e.subjects ?? []).map(t),
			tools: groupTools(e.tools ?? []),
			tags: [...(e.tags ?? []), ...(e.tools ?? []).map(toolId)],
			roleTools: (e.tools ?? []).map(toolId),
			context: e.context ? t(e.context) : undefined,
		})),
		languages: (cv.languages ?? []).filter(isPublic).map((l) => ({
			language: t(l.language),
			icon: l.icon,
			level: t(l.level),
			// CEFR first (EU focus), then ILR.
			codes: [...(l.levels ?? [])]
				.sort((a, b) => (a.scale === 'CEFR' ? -1 : 0) - (b.scale === 'CEFR' ? -1 : 0))
				.map((x) => `${x.scale} ${x.code}`),
		})),
		// Expertise: skill groups, with each skill lit when the view highlights it.
		// Expertise and Tools list only what the written facts use: a skill tagged on some public line, role,
		// study or training, and a tool named on some public role, line or study. The groups give the order.
		expertise: (cv.expertiseGroups ?? [])
			.filter(isPublic)
			.map((g) => {
				const skills = g.skills
					.filter((id) => usedTags.has(id))
					.map((id) => ({
						id,
						label: t(tagLabel.get(id)!),
						highlighted: score([id]) > 0,
					}));
				return {
					id: g.id,
					name: t(g.name),
					icon: g.icon,
					skills,
					highlighted: skills.some((s) => s.highlighted),
				};
			})
			.filter((g) => g.skills.length > 0),
		skillGroups: (cv.skillGroups ?? [])
			.filter(isPublic)
			.map((g) => ({
				g,
				items: g.items.filter((i) => usedTools.some((u) => sameTool(u, i.name))),
			}))
			.filter(({ items }) => items.length > 0)
			.map(({ g, items }) => {
				// Each tool is a badge, found by the #tool search and by the group's own tags.
				const tools = items.map((i) => ({
					name: i.name,
					tags: [...new Set([toolId(i.name), ...(i.tags ?? []), ...(g.tags ?? [])])],
					// Only the tool itself or its own tags count: a category's broad tags would light every tool in it.
					highlighted: score([toolId(i.name), ...(i.tags ?? [])]) > 0,
				}));
				return {
					name: t(g.name),
					icon: g.icon,
					items: tools,
					highlighted: tools.some((x) => x.highlighted),
				};
			})
			.sort((a, b) => Number(b.highlighted) - Number(a.highlighted)),
		// Hobbies: interests set to public only (interests are private by default), each with its tools as
		// badges. They count towards the Expertise and Tools sections like the work facts do.
		hobbies: (cv.interests ?? [])
			.filter((h) => h.visibility === 'public')
			.map((h) => {
				const tools = (h.tools ?? [])
					.map((name) => ({ name, id: toolId(name), highlighted: score([toolId(name)]) > 0 }))
					.sort((a, b) => a.name.localeCompare(b.name, localeOf(lang), { sensitivity: 'base' }));
				// Expertise a hobby uses, as the same skills the CV is searched by.
				const skills = (h.tags ?? [])
					.map((id) => ({ id, label: t(tagLabel.get(id)!), highlighted: score([id]) > 0 }))
					.sort((a, b) => a.label.localeCompare(b.label, localeOf(lang), { sensitivity: 'base' }));
				return {
					name: t(h.name),
					// Relevant to a position view when one of its skills or tools is.
					highlighted: [...skills, ...tools].some((x) => x.highlighted),
					icon: h.icon,
					summary: h.summary ? t(h.summary) : undefined,
					skills,
					tools,
					tags: [...skills.map((x) => x.id), ...tools.map((x) => x.id)],
				};
			}),
		trainings: split(cv.trainings).map((x) => ({
			name: t(x.name),
			highlighted: x.highlighted,
			tags: publicTags(x),
		})),
		// Every skill the page can be searched by: tags on public items, and the skills in public groups.
		tagIndex: [
			...[...new Set([...usedTags, ...publicTags(cv.skillGroups)])].map((id) => ({ id, label: t(tagLabel.get(id)!) })),
			...usedTools.map((n) => ({ id: toolId(n), label: toolBase(n) })).filter((x) => !usedTags.has(x.id)),
		]
			.filter((x, i, all) => all.findIndex((y) => y.id === x.id) === i)
			.sort((a, b) => a.label.localeCompare(b.label, localeOf(lang))),
	};
}

export const viewLabel = (view: View, lang: string = defaultLanguage) => resolve(view.label, lang);

/** When the CV was last updated (YYYY-MM-DD): the editor sets it on every save. */
export const lastUpdated = cv.meta.updated;
/** The last update as a date to read in a language: Dec 22, 2026 or December 22, 2026; 2026. dec. 22. or 2026. december 22. */
export const formatUpdated = (month: 'short' | 'long' = 'short', lang: string = defaultLanguage) =>
	new Intl.DateTimeFormat(localeOf(lang), { day: 'numeric', month, year: 'numeric', timeZone: 'UTC' }).format(new Date(`${lastUpdated}T00:00:00Z`));

// Plain ASCII words joined by `sep`: "Richárd Ládi" → Richard-Ladi, "R&D Manager" → RD_Manager.
const asciiName = (x: string, sep: string) =>
	x
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/&/g, '')
		.split(/[^A-Za-z0-9]+/)
		.filter(Boolean)
		.join(sep);

/** More than one language in meta.languages: every page then lives under its language (/en/, /hu/plm-manager/),
 * the addresses without one forward to the visitor's language, and the pages show a language switcher. With one
 * language the site has no prefixes and no switcher: /, /plm-manager/. */
export const multilingual = languages.length > 1;
/** The address of a page (/contact/, /plm-manager/) in a language. */
export const pagePath = (page: string, lang: string = defaultLanguage) => (multilingual ? `/${lang}${page}` : page);
/** URL of a view in a language. */
export const viewPath = (view: View, lang: string = defaultLanguage) => pagePath(view.path, lang);

/** Address of a view's PDF CV, next to its page and stable across updates so shared links keep working:
 * /cv.pdf for the full CV, /plm-manager/cv.pdf for a position (under /en/, /hu/ … with several languages). The file is saved as pdfDownloadName. */
export const pdfPath = (view: View, lang: string = defaultLanguage) => `${viewPath(view, lang)}cv.pdf`;

/** Name the PDF is saved under: dated by the last update, in the page's language, and ending with that
 * language's code: 20261222_Richard_Ladi_CV_PLM_Manager_EN.pdf, 20261222_Richard_Ladi_CV_EN.pdf. */
export const pdfDownloadName = (view: View, lang: string = defaultLanguage) =>
	[
		lastUpdated.replace(/-/g, ''),
		asciiName(resolve(cv.identity.name, lang), '_'),
		asciiName(ui(lang)('cvFileWord'), '_'),
		...(view.path === '/' ? [] : [asciiName(resolve(view.label, lang), '_')]),
		lang.toUpperCase(),
	].join('_') + '.pdf';

export const languageNames: Record<string, { native: string; short: string }> = {
	en: { native: 'English', short: 'EN' },
	sv: { native: 'Svenska', short: 'SV' },
	hu: { native: 'Magyar', short: 'HU' },
};

/** The parts of the CV page, in page order: its bookmarks, and the phone menu's (on every page). */
export const tocFor = (p: { brief: unknown[]; volunteering: unknown[]; hobbies: unknown[] }, lang: string = defaultLanguage) => {
	const u = ui(lang);
	return [
		{ id: 'experience', label: u('experience'), icon: 'briefcase-business' },
		...(p.brief.length > 0 ? [{ id: 'earlier', label: u('earlier'), icon: 'history', sub: true }] : []),
		{ id: 'education', label: u('education'), icon: 'graduation-cap' },
		...(p.volunteering.length > 0 ? [{ id: 'volunteering', label: u('volunteering'), icon: 'hand-heart' }] : []),
		{ id: 'languages', label: u('languages'), icon: 'languages' },
		{ id: 'expertise', label: u('expertise'), icon: 'target' },
		{ id: 'tools', label: u('tools'), icon: 'wrench' },
		...(p.hobbies.length > 0 ? [{ id: 'hobbies', label: u('hobbies'), icon: 'puzzle' }] : []),
	] as { id: string; label: string; icon: string; sub?: boolean }[];
};
