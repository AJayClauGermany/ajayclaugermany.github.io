import { describe, expect, it } from 'vitest';
import config from '../../portfolio.config.js';
import { parseProjectFrontmatter } from '../../src/lib/utils/projectFrontmatter.js';
import { renderMarkdownBody } from '../../src/lib/utils/markdown.js';
import { categorize, describeProject, isShown, pickFeatured, toMarkdown } from './project.js';
import { readReadme, summarize } from './readme.js';

const repoUrl = 'https://github.com/AJayClauGermany/demo';
const read = (markdown) => readReadme(markdown, { repoUrl });

const repo = (changes = {}) => ({
	name: 'demo',
	owner: { login: 'AJayClauGermany' },
	private: false,
	visibility: 'public',
	html_url: repoUrl,
	pushed_at: '2026-12-01T10:00:00Z',
	topics: [],
	...changes
});
const describeRepo = (changes, extra = {}) =>
	describeProject(
		{ repo: repo(changes), languages: {}, readme: null, liveUrl: null, ...extra },
		config
	);

describe('isShown', () => {
	it('shows only the public repositories of the organization', () => {
		expect(isShown(repo(), config)).toBe(true);
		expect(isShown(repo({ private: true, visibility: 'private' }), config)).toBe(false);
		expect(isShown(repo({ visibility: 'internal' }), config)).toBe(false);
		expect(isShown(repo({ private: undefined }), config)).toBe(false);
		expect(isShown(repo({ owner: { login: 'someone-else' } }), config)).toBe(false);
	});

	it('respects the exclusions and the topic that hides', () => {
		expect(isShown(repo({ name: '.github' }), config)).toBe(false);
		expect(isShown(repo({ topics: ['portfolio-hide'] }), config)).toBe(false);
	});
});

describe('categorize', () => {
	const of = (name, description = '', topics = []) =>
		categorize({ name, description, topics }, config);

	it('goes by topic, then by words, then falls back', () => {
		expect(of('tauri-thing', '', ['web'])).toBe('web');
		expect(of('tauri-thing')).toBe('tauri & wasm');
		expect(of('floor-lang')).toBe('languages');
		expect(of('thing')).toBe(config.fallbackCategory);
	});
});

describe('readReadme', () => {
	it('keeps the intro and the descriptive sections only', () => {
		const intro = 'A long enough introduction. '.repeat(10);
		const { title, html } = read(
			`# My *Demo*\n\n${intro}\n\n## Install\n\nnpm i\n\n## Features\n\nFast\n`
		);
		expect(title).toBe('My Demo');
		expect(html).toContain('<h3>Features</h3>');
		expect(html).not.toContain('Install');
	});

	it('takes the first section when there is hardly an intro', () => {
		expect(read('# Demo\n\n## Brief\n\nWhat it is.').summary).toBe('What it is');
	});

	it('makes addresses absolute and drops pictures from elsewhere', () => {
		const { html, image } = read(
			'# D\n\n[![ci](https://img.shields.io/x.svg)](https://ci.example)\n\n' +
				'[doc](docs/a.md) [top](#use) ![shot](./img/a.png)'
		);
		expect(html).toContain(`href="${repoUrl}/blob/HEAD/docs/a.md"`);
		expect(html).toContain(`href="${repoUrl}#use"`);
		expect(image).toBe('https://raw.githubusercontent.com/AJayClauGermany/demo/HEAD/img/a.png');
		expect(html).not.toMatch(/shields|ci\.example/);
	});

	it('lets nothing through that could run', () => {
		const { html } = read(
			'# D\n\n<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n' +
				'[x](javascript:alert(1)) <b onclick="y">bold</b> <kbd>K</kbd>'
		);
		expect(html).not.toMatch(/<script|onerror|javascript:|onclick/);
		expect(html).toContain('<kbd>K</kbd>');
	});
});

describe('summarize', () => {
	it('cuts at a sentence and leaves no final period', () => {
		expect(summarize('Short one.')).toBe('Short one');
		const sentence = 'This sentence is just about sixty characters long, or nearly.';
		expect(summarize(`${sentence} ${'word '.repeat(60)}`)).toBe(sentence.slice(0, -1));
	});
});

describe('pickFeatured', () => {
	it('puts chosen projects first, then the latest live ones', () => {
		const projects = [
			{ ...describeRepo({ name: 'old', topics: ['featured'], pushed_at: '2020-01-01T00:00:00Z' }) },
			{ ...describeRepo({ name: 'live' }, { liveUrl: 'https://a.example/' }) },
			{ ...describeRepo({ name: 'plain' }) }
		];
		const picked = (max) =>
			pickFeatured(projects, { ...config, maxFeatured: max })
				.filter((p) => p.featured)
				.map((p) => p.slug);
		expect(picked(8)).toEqual(['old', 'live']);
		expect(picked(1)).toEqual(['old']);
	});
});

describe('toMarkdown', () => {
	it('survives the trip through microfolio, blank lines in code included', () => {
		const readme = read(
			'# Demo: "quoted"\n\nWhat it is.\n\n```js\na\n\n\n# b\n```\n\n- one\n\n- two\n'
		);
		const [project] = pickFeatured([describeRepo({}, { readme })], config);
		const raw = toMarkdown(project);

		const { metadata, problem } = parseProjectFrontmatter(raw, 'demo');
		expect(problem).toBeUndefined();
		expect(metadata).toMatchObject({ title: 'Demo: "quoted"', description: 'What it is' });

		const page = renderMarkdownBody(raw);
		expect(page).toContain('a&#10;&#10;\n# b');
		expect(page).not.toContain('<h1>');
		expect(page.match(/<li>/g)).toHaveLength(2);
	});

	it('copes with a repository that has nothing in it yet', () => {
		const project = describeRepo({ description: null });
		expect(project.title).toBe('Demo');
		expect(toMarkdown(project)).toContain('no README yet');
	});
});
