#!/usr/bin/env node

// Fills content/projects/ from the organization's public repositories.
//
//   pnpm sync
//
// The deploy workflow runs this before every build, so what it writes is never
// committed. Any answer from GitHub that is not a clean one stops it: a failed
// run leaves the published site as it was, a half-read one would empty it.

import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import config from '../portfolio.config.js';
import {
	describeProject,
	isShown,
	liveUrlOf,
	pickFeatured,
	toMarkdown
} from './portfolio/project.js';
import { readReadme } from './portfolio/readme.js';
import {
	captureSite,
	drawCard,
	frameImage,
	openBrowser,
	saveThumbnail
} from './portfolio/thumbnails.js';

const projectsDir = fileURLToPath(new URL('../content/projects/', import.meta.url));
const ATTEMPTS = 3;

async function request(url, headers = {}) {
	for (let attempt = 1; ; attempt++) {
		let problem;
		try {
			const response = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
			if (response.ok || response.status === 404) return response;
			problem = new Error(`${url} answered ${response.status}: ${await response.text()}`);
			if (response.status < 500 && response.status !== 429)
				throw Object.assign(problem, { final: true });
		} catch (error) {
			problem = error;
		}
		if (problem.final || attempt === ATTEMPTS) throw problem;
		await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
	}
}

async function api(path) {
	const token = process.env.GITHUB_TOKEN;
	const response = await request(`https://api.github.com${path}`, {
		Accept: 'application/vnd.github+json',
		'X-GitHub-Api-Version': '2022-11-28',
		'User-Agent': 'portfolio-sync',
		...(token && { Authorization: `Bearer ${token}` })
	});
	return response.status === 404 ? null : response.json();
}

async function listRepos() {
	const repos = [];
	for (let page = 1; ; page++) {
		const batch = await api(`/orgs/${config.owner}/repos?type=public&per_page=100&page=${page}`);
		if (!batch) throw new Error(`No organization named ${config.owner}`);
		repos.push(...batch);
		if (batch.length < 100) return repos.filter((repo) => isShown(repo, config));
	}
}

async function readProject(repo, context) {
	const [languages, file] = await Promise.all([
		api(`/repos/${repo.full_name}/languages`),
		api(`/repos/${repo.full_name}/readme`)
	]);
	const markdown = file && Buffer.from(file.content, 'base64').toString('utf8');
	const readme = markdown && readReadme(markdown, { repoUrl: repo.html_url, path: file.path });

	// A site that does not answer is not offered as a link either
	const url = liveUrlOf(repo);
	const screenshot = url && (await captureSite(context, url));
	return {
		...describeProject(
			{ repo, languages: languages ?? {}, readme, liveUrl: screenshot ? url : null },
			config
		),
		screenshot
	};
}

async function makeThumbnail(project, context) {
	if (project.screenshot) {
		return [project.screenshot, `Screenshot of ${project.liveUrl.replace(/^https?:\/\//, '')}`];
	}
	if (project.image) {
		try {
			const response = await request(project.image);
			if (!response.ok) throw new Error(`answered ${response.status}`);
			const picture = Buffer.from(await response.arrayBuffer());
			return [await frameImage(picture), `${project.title}, from its README`];
		} catch (error) {
			console.warn(`⚠️  ${project.image}: ${error.message}`);
		}
	}
	const categoryNames = config.categories.map(({ name }) => name);
	return [await drawCard(context, project, categoryNames), null];
}

/** Runs a few at a time, and hands the results back in order. */
async function mapLimit(items, limit, fn) {
	const results = [];
	let next = 0;
	const worker = async () => {
		while (next < items.length) {
			const i = next++;
			results[i] = await fn(items[i]);
		}
	};
	await Promise.all(Array.from({ length: limit }, worker));
	return results;
}

const repos = await listRepos();
if (repos.length === 0) throw new Error(`No public repository to show in ${config.owner}`);

const browser = await openBrowser();
try {
	const read = await mapLimit(repos, 4, (repo) => readProject(repo, browser.context));
	const projects = pickFeatured(read, config);

	for (const name of await readdir(projectsDir)) {
		if (!name.startsWith('.')) await rm(join(projectsDir, name), { recursive: true });
	}
	await mapLimit(projects, 4, async (project) => {
		const dir = join(projectsDir, project.slug);
		await mkdir(dir, { recursive: true });
		await writeFile(join(dir, 'index.md'), toMarkdown(project));
		const [picture, caption] = await makeThumbnail(project, browser.context);
		await saveThumbnail(picture, join(dir, 'thumbnail.jpg'), caption);
	});

	for (const { slug, type, status, featured, liveUrl } of projects) {
		console.log(`${featured ? '★' : ' '} ${slug} — ${type}, ${status}${liveUrl ? ', live' : ''}`);
	}
	console.log(`✅ ${projects.length} projects from ${config.owner}`);
} finally {
	await browser.close();
}
