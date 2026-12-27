// Types for src/data/cv.json and the check that guards it. Shared by the site build (cv.ts)
// and the local editor (tools/cv-editor), so both apply exactly the same rules.
import Ajv2020 from 'ajv/dist/2020';
import schema from '../data/cv.schema.json';

// ---------- types (mirror cv.schema.json) ----------

export type LocalizedText = string | Record<string, string>;
export type Visibility = 'public' | 'private';
export type VariantKey = 'short' | 'people_focus' | 'pl_focus' | 'technical';

export interface Achievement {
	id: string;
	text: LocalizedText;
	variants?: Partial<Record<VariantKey, LocalizedText>>;
	tags: string[];
	tools?: string[];
	priority: number;
	visibility?: Visibility;
}

export interface Responsibility {
	id: string;
	text: LocalizedText;
	priority: number;
	tags?: string[];
	tools?: string[];
	visibility?: Visibility;
}

export interface Company {
	id: string;
	kind?: 'employer' | 'client';
	name?: string;
	/** Shown instead of name, for a client that must stay unnamed. */
	publicName?: LocalizedText;
	industry?: string;
	/** Linked from the name on hover; a subsidiary without one uses its group's. */
	website?: string;
	linkedin?: string;
	logo?: string;
	context?: LocalizedText;
	groupId?: string;
	visibility?: Visibility;
}

export interface Role {
	id: string;
	companyId: string;
	kind?: 'employment' | 'internship' | 'volunteering' | 'freelance';
	/** The qualification this role was part of (a mandatory industry practice); shown under it in Education. */
	educationId?: string;
	title: LocalizedText;
	location: LocalizedText;
	start: string;
	end: string;
	/** What the position is, in one or two sentences. */
	summary?: LocalizedText;
	/** What the position is accountable for, one item each. */
	responsibilities?: Responsibility[];
	/** A role held in separate stretches, oldest first, all within start and end. */
	periods?: { start: string; end: string }[];
	detail?: 'full' | 'brief';
	parallelWith?: string[];
	/** Names of tools from the Tools section. */
	tools?: string[];
	/** Show the Expertise / Tools lists on the card; both default true. */
	showExpertise?: boolean;
	showTools?: boolean;
	tags?: string[];
	achievements?: Achievement[];
	assignments?: Assignment[];
	visibility?: Visibility;
}

/** A client project inside a consulting role. */
export interface Assignment {
	tools?: string[];
	id: string;
	clientId: string;
	project: LocalizedText;
	role: LocalizedText;
	location?: LocalizedText;
	start: string;
	end: string;
	summary?: LocalizedText;
	/** Your role on the assignment. */
	roleSummary?: LocalizedText;
	responsibilities?: Responsibility[];
	tags?: string[];
	achievements?: Achievement[];
	visibility?: Visibility;
}

export interface Tagged {
	tags?: string[];
	visibility?: Visibility;
}

export interface View {
	id: string;
	path: string;
	label: LocalizedText;
	summaryId: string;
	tags: string[];
	/** Whole expertise groups whose skills are highlighted too. */
	groups?: string[];
	/** Tools to highlight, by their Tools section name. */
	tools?: string[];
	/** The roles relevant to this position; only these are highlighted. */
	roles?: string[];
	/** A neutral icon by its Lucide name, shown on the position button. */
	icon?: string;
	variants?: VariantKey[];
}

/** A named group of skills; each skill is a tag. */
export interface ExpertiseGroup {
	id: string;
	name: LocalizedText;
	/** A neutral icon by its Lucide name, shown before the group name. */
	icon?: string;
	skills: string[];
	visibility?: Visibility;
}

export interface CvDocument {
	meta: { defaultLanguage: string; languages: string[] };
	identity: {
		name: LocalizedText;
		headline: LocalizedText;
		location: { city?: LocalizedText; country: LocalizedText; cityVisibility?: Visibility };
		contacts?: { kind: string; value: string; visibility: Visibility }[];
	};
	summaries: { id: string; text: LocalizedText; visibility?: Visibility }[];
	companies: Company[];
	roles: Role[];
	education: (Tagged & { id: string; institution: LocalizedText; website?: string; linkedin?: string; qualification: LocalizedText; icon?: string; start?: string; year: string; location?: LocalizedText; note?: LocalizedText; thesis?: LocalizedText; subjects?: LocalizedText[]; tools?: string[]; context?: LocalizedText; logo?: string })[];
	languages?: { language: LocalizedText; icon?: string; level: LocalizedText; levels?: { scale: 'ILR' | 'CEFR'; code: string }[]; visibility?: Visibility }[];
	expertiseGroups?: ExpertiseGroup[];
	skillGroups?: (Tagged & { id: string; name: LocalizedText; icon?: string; items: { name: string; tags?: string[] }[] })[];
	trainings?: (Tagged & { id: string; name: LocalizedText })[];
	interests?: { name: LocalizedText; icon?: string; summary?: LocalizedText; tags?: string[]; tools?: string[]; visibility?: Visibility }[];
	tags: { id: string; label: LocalizedText }[];
	views: View[];
	/** The site's own texts, in every language. */
	interface?: { id: string; text: LocalizedText; note?: string }[];
}

// ---------- load and check ----------

/**
 * Whether a role's tool names a Tools section entry: the same name, or the same name before any brackets,
 * so "Microsoft Office (Excel, Word, PowerPoint)" names "Microsoft Office (Word, Excel, PowerPoint, Access, …)".
 */
export const sameTool = (a: string, b: string) => {
	return a === b || toolBase(a).toLowerCase() === toolBase(b).toLowerCase();
};

/** A tool's name without the text in brackets: "Microsoft Office (Excel, Word)" is "Microsoft Office". */
export const toolBase = (s: string) => s.replace(/\s*\(.*\)\s*$/, '').trim();

/**
 * Checks a parsed cv.json against the schema and the references the schema cannot express. Throws with every problem found.
 * `against` lets the local editor pass the schema as it is on disk right now.
 */
export function check(doc: unknown, against: object = schema): CvDocument {
	const ajv = new Ajv2020({ allErrors: true, strict: false });
	const validate = ajv.compile(against);
	if (!validate(doc)) {
		const lines = (validate.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message}`);
		throw new Error(`src/data/cv.json does not match cv.schema.json:\n  ${lines.join('\n  ')}`);
	}
	const cv = doc as CvDocument;

	// References that JSON Schema cannot check.
	const problems: string[] = [];
	const unique = (list: { id: string }[], what: string) => {
		const seen = new Set<string>();
		for (const { id } of list) {
			if (seen.has(id)) problems.push(`duplicate ${what} id "${id}"`);
			seen.add(id);
		}
		return seen;
	};
	const tagIds = unique(cv.tags, 'tag');
	const companyIds = unique(cv.companies, 'company');
	const roleIds = unique(cv.roles, 'role');
	const summaryIds = unique(cv.summaries, 'summary');
	const assignments = cv.roles.flatMap((r) => r.assignments ?? []);
	unique(assignments, 'assignment');
	unique([...cv.roles.flatMap((r) => r.achievements ?? []), ...assignments.flatMap((a) => a.achievements ?? [])], 'achievement');
	unique([...cv.roles.flatMap((r) => r.responsibilities ?? []), ...assignments.flatMap((a) => a.responsibilities ?? [])], 'responsibility');
	unique(cv.views, 'view');

	// A role's tools must be listed in the Tools section, so the two stay in step.
	// The same goes for tools on a single line or assignment.
	const toolNames = (cv.skillGroups ?? []).flatMap((g) => g.items.map((i) => i.name));
	const toolLists: (readonly [string, string[] | undefined])[] = [
		...cv.education.map((e) => [`education ${e.id}`, e.tools] as const),
		...cv.views.map((v) => [`view ${v.id}`, v.tools] as const),
		...(cv.interests ?? []).map((h) => [`interest "${typeof h.name === 'string' ? h.name : JSON.stringify(h.name)}"`, h.tools] as const),
		...cv.roles.flatMap((r) => [
			[`role ${r.id}`, r.tools] as const,
			...[...(r.responsibilities ?? []), ...(r.achievements ?? [])].map((x) => [`line ${x.id}`, x.tools] as const),
			...(r.assignments ?? []).flatMap((a) => [
				[`assignment ${a.id}`, a.tools] as const,
				...[...(a.responsibilities ?? []), ...(a.achievements ?? [])].map((x) => [`line ${x.id}`, x.tools] as const),
			]),
		]),
	];
	for (const [who, list] of toolLists)
		for (const n of list ?? []) if (!toolNames.some((x) => sameTool(x, n))) problems.push(`${who}: tool "${n}" is not in the Tools section`);

	// House style: every bullet (responsibility or achievement) is one sentence with no period at the end.
	const bullets = [
		...cv.roles.flatMap((r) => [...(r.responsibilities ?? []), ...(r.achievements ?? [])]),
		...assignments.flatMap((a) => [...(a.responsibilities ?? []), ...(a.achievements ?? [])]),
	] as { id: string; text: LocalizedText; variants?: Record<string, LocalizedText> }[];
	const wordings = (v: LocalizedText) => (typeof v === 'string' ? [v] : Object.values(v ?? {}));
	for (const b of bullets) {
		for (const s of [...wordings(b.text), ...Object.values(b.variants ?? {}).flatMap(wordings)]) {
			const line = String(s).trimEnd();
			if (line.endsWith('.') && !line.endsWith('...')) problems.push(`bullet ${b.id}: no period at the end: "${line.slice(-50)}"`);
			else if (/[.!?]\s+[A-Z]/.test(line)) problems.push(`bullet ${b.id}: one sentence per bullet: "${line.slice(0, 60)}…"`);
		}
	}
	const groupIds = unique(cv.expertiseGroups ?? [], 'expertise group');

	const checkTags = (tags: string[] | undefined, where: string) => {
		for (const t of tags ?? []) if (!tagIds.has(t)) problems.push(`${where}: unknown tag "${t}"`);
	};
	for (const c of cv.companies) {
		if (c.groupId && !companyIds.has(c.groupId)) problems.push(`company ${c.id}: unknown groupId "${c.groupId}"`);
	}
	for (const r of cv.roles) {
		if (!companyIds.has(r.companyId)) problems.push(`role ${r.id}: unknown companyId "${r.companyId}"`);
		for (const p of r.parallelWith ?? []) if (!roleIds.has(p)) problems.push(`role ${r.id}: unknown parallelWith "${p}"`);
		checkTags(r.tags, `role ${r.id}`);
		for (const x of r.periods ?? [])
			if (x.start < r.start || (r.end !== 'present' && x.end > r.end) || x.end < x.start)
				problems.push(`role ${r.id}: period ${x.start}–${x.end} lies outside the role or ends before it starts`);
		if (r.educationId && !cv.education.some((e) => e.id === r.educationId))
			problems.push(`role ${r.id}: unknown educationId "${r.educationId}"`);
		for (const a of r.achievements ?? []) checkTags(a.tags, `achievement ${a.id}`);
		for (const x of r.responsibilities ?? []) checkTags(x.tags, `responsibility ${x.id}`);
		for (const a of r.assignments ?? []) {
			const client = cv.companies.find((c) => c.id === a.clientId);
			if (!client) problems.push(`assignment ${a.id}: unknown clientId "${a.clientId}"`);
			else if (client.kind !== 'client') problems.push(`assignment ${a.id}: company "${a.clientId}" needs "kind": "client"`);
			if (a.start < r.start) problems.push(`assignment ${a.id}: starts before its role ${r.id}`);
			checkTags(a.tags, `assignment ${a.id}`);
			for (const x of a.achievements ?? []) checkTags(x.tags, `achievement ${x.id}`);
			for (const x of a.responsibilities ?? []) checkTags(x.tags, `responsibility ${x.id}`);
		}
	}
	for (const e of cv.education) checkTags(e.tags, `education ${e.id}`);
	for (const g of cv.expertiseGroups ?? []) checkTags(g.skills, `expertise group ${g.id}`);
	for (const t of cv.trainings ?? []) checkTags(t.tags, `training ${t.id}`);
	for (const h of cv.interests ?? []) checkTags(h.tags, `interest "${typeof h.name === 'string' ? h.name : JSON.stringify(h.name)}"`);
	for (const g of cv.skillGroups ?? []) {
		checkTags(g.tags, `skill group ${g.id}`);
		for (const i of g.items) checkTags(i.tags, `skill ${i.name}`);
	}
	for (const v of cv.views) {
		checkTags(v.tags, `view ${v.id}`);
		for (const id of v.roles ?? []) if (!roleIds.has(id)) problems.push(`view ${v.id}: unknown role "${id}"`);
		for (const g of v.groups ?? []) if (!groupIds.has(g)) problems.push(`view ${v.id}: unknown expertise group "${g}"`);
		if (!summaryIds.has(v.summaryId)) problems.push(`view ${v.id}: unknown summaryId "${v.summaryId}"`);
	}
	if (!cv.views.some((v) => v.path === '/')) problems.push('no view has path "/" for the home page');
	if (problems.length) throw new Error(`src/data/cv.json has problems to fix:\n  ${problems.join('\n  ')}`);
	return cv;
}
