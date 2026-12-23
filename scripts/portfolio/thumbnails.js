// A picture for every project: its live site, else a picture from its README,
// else a card with its name.

import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { escapeHtml } from './readme.js';

// The 4:3 of the project cards
const WIDTH = 1200;
const HEIGHT = 900;
const CARD_COLORS = ['#334155', '#4338ca', '#047857', '#b45309', '#be185d', '#0f766e', '#1d4ed8'];

export async function openBrowser() {
	// CHROMIUM_PATH is for a machine with a browser Playwright did not install
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	const context = await browser.newContext({
		viewport: { width: WIDTH, height: HEIGHT },
		colorScheme: 'light',
		reducedMotion: 'reduce'
	});
	return { context, close: () => browser.close() };
}

/** A screenshot of a running site, or null when it does not answer. */
export async function captureSite(context, url) {
	const page = await context.newPage();
	try {
		const response = await page.goto(url, { waitUntil: 'load', timeout: 30_000 });
		if (!response?.ok()) throw new Error(`answered ${response?.status()}`);
		// Some pages never go quiet; what is drawn by then is good enough
		await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => {});
		await page.waitForTimeout(500);
		return await page.screenshot({ animations: 'disabled' });
	} catch (error) {
		console.warn(`⚠️  ${url}: ${error.message.split('\n')[0]}`);
		return null;
	} finally {
		await page.close();
	}
}

export async function frameImage(buffer) {
	// A small picture may double in size, not more: beyond that it only blurs
	const { width, height } = await sharp(buffer).metadata();
	const picture = await sharp(buffer)
		.resize(Math.min(width * 2, WIDTH - 160), Math.min(height * 2, HEIGHT - 160), { fit: 'inside' })
		.toBuffer();
	return sharp({
		create: { width: WIDTH, height: HEIGHT, channels: 3, background: '#d4d4d4' }
	})
		.composite([{ input: picture, gravity: 'centre' }])
		.png()
		.toBuffer();
}

/** Text stays within the middle 630px, which is what link previews crop to. */
export async function drawCard(context, project, categoryNames) {
	const color = CARD_COLORS[(categoryNames.indexOf(project.type) + 1) % CARD_COLORS.length];
	const page = await context.newPage();
	try {
		await page.setContent(`<!doctype html><style>
			* { box-sizing: border-box; margin: 0 }
			body { width: ${WIDTH}px; height: ${HEIGHT}px; padding: 170px 90px; background: ${color};
				color: #fff; font-family: 'IBM Plex Sans', Inter, 'Helvetica Neue', Arial, sans-serif;
				display: flex; flex-direction: column; justify-content: space-between }
			p { font-size: 40px }
			h1 { font-size: 104px; line-height: 1.05; font-weight: 700; letter-spacing: -0.02em;
				overflow-wrap: anywhere }
		</style><p>${escapeHtml(project.language ?? '')}</p><h1>${escapeHtml(project.title)}</h1>`);
		return await page.screenshot();
	} finally {
		await page.close();
	}
}

/** Written as microfolio expects it; the caption travels in the file's metadata. */
export function saveThumbnail(buffer, path, caption) {
	const image = sharp(buffer).flatten({ background: '#fff' }).jpeg({ quality: 85 });
	if (caption) image.withExif({ IFD0: { ImageDescription: caption } });
	return image.toFile(path);
}
