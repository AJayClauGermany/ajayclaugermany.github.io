// What the project sync (scripts/sync-projects.js) needs to be told. Everything
// else comes from GitHub: a new public repository shows up by itself.

export default {
	// Only this organization is ever read, and only its public repositories
	owner: 'AJayClauGermany',

	// Never shown. To hide a repository without editing this file, give it the
	// GitHub topic `portfolio-hide`.
	exclude: ['.github', 'ajayclaugermany.github.io'],

	// No push for this many days turns "active" into "inactive"
	activeDays: 90,

	// The home page shows repositories with the GitHub topic `featured` first,
	// then the most recently updated ones that have a live site, up to this many
	maxFeatured: 8,

	// Each project gets the first category whose name is one of its GitHub topics
	// (spaces and symbols as dashes: `tauri-wasm`), or else the first whose pattern
	// matches its name, description or topics. The home page links to these by
	// name: rename one here and rename it in content/index.md too.
	categories: [
		{ name: 'agents', match: /\bagents?\b|\bharness\b|\bskills?\b/i },
		{ name: 'tauri & wasm', match: /\btauri\b|\bwasm\b|\bwebassembly\b/i },
		{ name: 'languages', match: /\blang\b|\blanguages?\b|\blisp\b|\bcompiler\b/i },
		{ name: 'web', match: /svelte|\bcss\b|\bui\b/i },
		{ name: 'creative', match: /\bgame\b|\banimation\b|\bcanvas\b/i },
		{ name: 'learning', match: /\btesting\b|\bguides?\b|\bdocumentation\b|\btutorial\b/i }
	],
	fallbackCategory: 'tools',

	// Optional corrections, by repository name. Any of: title, description, type,
	// featured (true or false), tags.
	//   'some-repo': { title: 'A better title', type: 'tools' }
	overrides: {}
};
