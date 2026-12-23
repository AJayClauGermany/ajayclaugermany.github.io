// Turns a repository's README into what a project page shows: a title, a one
// paragraph summary and a short extract, with every address made absolute.

import { Marked } from 'marked';

const EXTRA_SECTIONS = /^(features|highlights|overview|status\b|what(['’]s| is) (in|included)\b)/i;
const INLINE_HTML = /^<\/?(br|kbd|sub|sup|b|i|em|strong|code|mark|del)\s*\/?>$/i;
const MIN_INTRO = 200;

/** The words of a token, without any markup. */
export function plainText(token) {
	if (token.type === 'image' || token.type === 'html') return '';
	if (token.type === 'br') return ' ';
	if (token.tokens) return token.tokens.map(plainText).join('');
	return token.text ?? '';
}

const clean = (text) => text.replace(/\s+/g, ' ').trim();

/** Shortens at the end of a sentence where there is one, between words otherwise. */
export function summarize(text, max = 220) {
	let out = clean(text);
	if (out.length > max) {
		const head = out.slice(0, max);
		const sentence = Math.max(...['. ', '! ', '? '].map((end) => head.lastIndexOf(end)));
		out = sentence > 40 ? head.slice(0, sentence + 1) : head.replace(/\s+\S*$/, '…');
	}
	// The cards add an ellipsis of their own
	return out.replace(/[.:]$/, '');
}

function resolver(repoUrl, readmePath) {
	const [, repoPath] = /^https:\/\/github\.com\/(.+)$/.exec(repoUrl);
	const resolve = (href, root) => {
		if (/^(https?:|mailto:)/i.test(href)) return href;
		if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) return null; // javascript:, data: and the like
		if (href.startsWith('#')) return `${repoUrl}${href}`;
		return new URL(href.replace(/^\/+/, root), root + readmePath).href;
	};
	return {
		link: (href) => resolve(href, `${repoUrl}/blob/HEAD/`),
		// Pictures from the repository only: a badge says nothing here, and any
		// other host would be one more company the privacy page has to name
		image: (href) => {
			const url = resolve(href, `https://raw.githubusercontent.com/${repoPath}/HEAD/`);
			return url?.startsWith('https://raw.githubusercontent.com/') ? url : null;
		}
	};
}

/** Intro plus the sections that describe the project; how to build it stays on GitHub. */
function selectTokens(tokens) {
	const sections = [{ heading: null, tokens: [] }];
	for (const token of tokens) {
		if (token.type === 'heading' && token.depth <= 2) {
			sections.push({ heading: token, tokens: [] });
		} else {
			sections.at(-1).tokens.push(token);
		}
	}
	// Whatever is above the title (badges, usually) belongs to the intro
	if (sections[1]?.heading.depth === 1) {
		const [before, title] = sections;
		sections.splice(0, 2, { heading: null, tokens: [...before.tokens, ...title.tokens] });
	}

	const [intro, ...rest] = sections;
	const introLength = clean(intro.tokens.map(plainText).join(' ')).length;
	return [
		...intro.tokens,
		...rest
			.filter(
				({ heading }, i) =>
					(i === 0 && introLength < MIN_INTRO) || EXTRA_SECTIONS.test(clean(plainText(heading)))
			)
			.flatMap(({ heading, tokens }) => [heading, ...tokens])
	];
}

/**
 * @returns {{ title: string, summary: string, image: string|null, html: string }}
 *   `image` is the first raster picture of the extract, `html` holds no blank
 *   line, so that Markdown takes it as a single block.
 */
export function readReadme(markdown, { repoUrl, path = 'README.md' }) {
	const urls = resolver(repoUrl, path);
	let image = null;

	const marked = new Marked({
		renderer: {
			heading({ tokens, depth }) {
				const level = Math.min(depth + 1, 6);
				return `<h${level}>${this.parser.parseInline(tokens)}</h${level}>\n`;
			},
			link(token) {
				const text = this.parser.parseInline(token.tokens);
				const href = urls.link(token.href);
				if (!href || !text.trim()) return text;
				return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${text}</a>`;
			},
			image({ href, text }) {
				const src = urls.image(href);
				if (!src) return '';
				if (/\.(png|jpe?g|webp)$/i.test(src)) image ??= src;
				return `<img src="${escapeHtml(src)}" alt="${escapeHtml(text)}" loading="lazy">`;
			},
			// READMEs are not reviewed as part of this site, so raw HTML is reduced
			// to formatting that cannot load or run anything
			html({ raw }) {
				return INLINE_HTML.test(raw.trim()) ? raw : '';
			},
			code(token) {
				return token.lang === 'mermaid' ? '' : false;
			}
		}
	});

	const source = markdown.replace(/^\uFEFF/, '').replace(/^(>\s*)\[!\w+\]\s*$/gm, '$1');
	const tokens = marked.lexer(source);
	const title = tokens.find((token) => token.type === 'heading' && token.depth === 1);
	const selected = selectTokens(tokens);
	const lead = selected.find((token) => token.type === 'paragraph' && clean(plainText(token)));

	return {
		title: title ? clean(plainText(title)) : '',
		summary: lead ? summarize(plainText(lead)) : '',
		html: marked
			.parser(selected)
			.replace(/<p>\s*<\/p>\n?/g, '')
			.trim()
			.replace(/\n(?=[ \t]*\n)/g, '&#10;'),
		// After the parser, which is what finds it
		image
	};
}

export function escapeHtml(text) {
	return String(text)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}
