// Decides what a repository looks like as a project. No network, no files.

import { stringify } from 'yaml';

const DAY = 24 * 60 * 60 * 1000;
export const HIDE_TOPIC = 'portfolio-hide';
export const FEATURED_TOPIC = 'featured';

/** The guard that keeps private work off the site, whatever the token can see. */
export function isShown(repo, config) {
	return (
		repo.private === false &&
		repo.visibility === 'public' &&
		repo.owner.login.toLowerCase() === config.owner.toLowerCase() &&
		!config.exclude.some((name) => name.toLowerCase() === repo.name.toLowerCase()) &&
		!repo.topics?.includes(HIDE_TOPIC)
	);
}

export function prettifyName(name) {
	const words = name.replace(/[-_]+/g, ' ').trim();
	return words.charAt(0).toUpperCase() + words.slice(1);
}

const slugify = (text) =>
	text
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

export function categorize({ name, description, topics }, config) {
	const byTopic = config.categories.find((category) => topics.includes(slugify(category.name)));
	if (byTopic) return byTopic.name;
	const text = [name.replace(/[-_]/g, ' '), description, ...topics].join(' ');
	return config.categories.find(({ match }) => match.test(text))?.name ?? config.fallbackCategory;
}

export function statusOf(repo, config, now = Date.now()) {
	if (repo.archived) return 'archived';
	return now - new Date(repo.pushed_at) <= config.activeDays * DAY ? 'active' : 'inactive';
}

/** The languages that make up at least a tenth of the code, biggest first. */
export function mainLanguages(languages) {
	const total = Object.values(languages).reduce((sum, bytes) => sum + bytes, 0);
	return Object.entries(languages)
		.filter(([, bytes]) => bytes / total >= 0.1)
		.sort((a, b) => b[1] - a[1])
		.slice(0, 4)
		.map(([language]) => language);
}

/** Where GitHub Pages or the repository's own homepage field says it is running. */
export function liveUrlOf(repo) {
	if (/^https?:\/\//i.test(repo.homepage ?? '')) return repo.homepage;
	if (repo.has_pages) return `https://${repo.owner.login.toLowerCase()}.github.io/${repo.name}/`;
	return null;
}

export function describeProject({ repo, languages, readme, liveUrl }, config, now) {
	const topics = repo.topics ?? [];
	const description = (repo.description || readme?.summary || '').trim().replace(/\.$/, '');
	const override = config.overrides[repo.name] ?? {};
	const visibleTopics = topics.filter((topic) => topic !== FEATURED_TOPIC);

	return {
		slug: repo.name.toLowerCase(),
		title: readme?.title && readme.title.length <= 60 ? readme.title : prettifyName(repo.name),
		description: description || 'No description yet',
		date: repo.pushed_at.slice(0, 10),
		pushedAt: repo.pushed_at,
		type: categorize({ name: repo.name, description, topics }, config),
		tags: [...new Set([...mainLanguages(languages), ...visibleTopics])],
		language: repo.language,
		license: repo.license && repo.license.spdx_id !== 'NOASSERTION' ? repo.license.spdx_id : null,
		status: statusOf(repo, config, now),
		pinned: topics.includes(FEATURED_TOPIC),
		repoUrl: repo.html_url,
		liveUrl,
		html: readme?.html ?? '',
		image: readme?.image ?? null,
		...override
	};
}

/** Marks what the home page shows; an override of `featured` always wins. */
export function pickFeatured(projects, config) {
	const newestFirst = [...projects].sort((a, b) => b.pushedAt.localeCompare(a.pushedAt));
	const chosen = [
		...newestFirst.filter((p) => p.featured === true),
		...newestFirst.filter((p) => p.featured === undefined && p.pinned),
		...newestFirst.filter(
			(p) => p.featured === undefined && !p.pinned && p.liveUrl && p.status !== 'archived'
		)
	].slice(0, config.maxFeatured);
	return projects.map((project) => ({ ...project, featured: chosen.includes(project) }));
}

/** The project's index.md, in the frontmatter microfolio reads. */
export function toMarkdown(project) {
	const frontmatter = {
		title: project.title,
		date: project.date,
		// microfolio's fields come from architecture; src/lib/locales/en.json
		// labels these two "Language" and "License"
		...(project.language && { location: project.language }),
		...(project.license && { surface_area: project.license }),
		description: project.description,
		type: project.type,
		tags: project.tags,
		status: project.status,
		featured: project.featured
	};
	const links = [
		project.liveUrl && `[Open the live site](<${encodeURI(decodeURI(project.liveUrl))}>)`,
		`[Source on GitHub](${project.repoUrl})`
	].filter(Boolean);
	const parts = [
		`---\n${stringify(frontmatter)}---`,
		`**${links.join(' · ')}**`,
		project.html
			? `<div class="readme">\n${project.html}\n</div>\n\n[Read the full README](${project.repoUrl}#readme)`
			: 'This project has no README yet.'
	];
	return `${parts.join('\n\n')}\n`;
}
