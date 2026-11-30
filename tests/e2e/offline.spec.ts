/** The build exactly as published on GitHub Pages (below /Clavile/), see Keel's e2eConfig. */
import { expect, test, type Page } from '@playwright/test';
import { e2eUrls } from 'keel/test/playwright';
import { backToMenu, continueButton, fileAction, openCard, startRound, waitForApp } from './app';
import { fileURLToPath } from 'node:url';

/** The published build's address (Keel's config) */
let PUBLISHED = '';
// (Playwright requires the first argument destructured: `{}`, not `_`)
test.beforeEach(({}, testInfo) => void (PUBLISHED = e2eUrls(testInfo).published));
const FIXTURE = fileURLToPath(new URL('../fixtures/example.json', import.meta.url));

/**
 * Answers a "play this scale" question with the hint's help (the published build has no test hook
 * to read the answer from): the hint marks the scale's keys, played left to right
 */
async function playHintedScale(page: Page) {
	await page.getByRole('button', { name: 'Hint', exact: true }).click();
	const marked = page.getByRole('group', { name: 'Piano' }).locator('button.mark');
	await expect(marked.first()).toBeVisible();
	const keys = await marked.evaluateAll((buttons) => buttons.map((b) => ({ label: b.getAttribute('aria-label')!, x: b.getBoundingClientRect().left })).sort((a, b) => a.x - b.x).map((b) => b.label));
	for (const label of keys) await page.getByRole('group', { name: 'Piano' }).getByRole('button', { name: label, exact: true }).click();
	await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeVisible();
}

test('the installed app works offline, with its data', async ({ page, context }) => {
	await page.goto(PUBLISHED);
	// the service worker takes over once it has cached the app
	await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));

	await waitForApp(page);
	const chooser = page.waitForEvent('filechooser');
	await fileAction(page, 'Import');
	await (await chooser).setFiles(FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await openCard(page, 'Scales');
	await expect(continueButton(page, 'Scales')).toHaveText('Continue · 2 points');

	await context.setOffline(true);
	// served by the service worker (Firefox's offline mode would also serve the HTTP cache)
	const response = await page.reload();
	expect(response?.fromServiceWorker()).toBe(true);
	await openCard(page, 'Scales');
	await expect(continueButton(page, 'Scales')).toHaveText('Continue · 2 points');

	// practising offline: an answer is kept (the fixture's round had two)
	await continueButton(page, 'Scales').click();
	await expect(page.getByText('3 / 10')).toBeVisible();
	await playHintedScale(page);
	await page.reload();
	await expect(page.getByText('4 / 10')).toBeVisible();
	// and a new round can be started
	await backToMenu(page);
	await startRound(page, 'The keyboard');
	await backToMenu(page);
	await openCard(page, 'The keyboard');
	await expect(continueButton(page, 'The keyboard')).toBeVisible();
});

test('everything is served below the base path and the app can be installed', async ({ page, request }) => {
	await page.goto(PUBLISHED);
	const touchIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
	expect(touchIcon).toBe('/Clavile/apple-touch-icon.png');
	expect((await request.get(new URL(touchIcon!, PUBLISHED).href)).ok()).toBe(true);

	const manifestUrl = new URL((await page.locator('link[rel="manifest"]').getAttribute('href'))!, PUBLISHED).href;
	const manifest = await (await request.get(manifestUrl)).json();
	expect(manifest).toMatchObject({ name: 'Clavile', display: 'standalone' });
	// start_url and scope resolve to the app's folder on Pages
	expect(new URL(manifest.start_url, manifestUrl).href).toBe(PUBLISHED);
	expect(new URL(manifest.scope, manifestUrl).href).toBe(PUBLISHED);
	for (const icon of manifest.icons) expect((await request.get(new URL(icon.src, manifestUrl).href)).ok()).toBe(true);

	const registration = await page.evaluate(() => navigator.serviceWorker.ready.then((r) => r.scope));
	expect(registration).toBe(PUBLISHED);
});
