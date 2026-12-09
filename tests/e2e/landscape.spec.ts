/** A phone held sideways: rounds and lessons fit the screen, question left, answer right, a short piano below. */
import { expect, test, type Page } from '@playwright/test';
import { prompt, startRound, waitForApp } from './app';

test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 844, height: 390 });
});

/** Everything on screen without scrolling: the prompt and Hint side by side, the whole piano, keys at most 36 % tall */
async function expectFits(page: Page) {
	expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
	const ask = (await prompt(page).boundingBox())!;
	const hint = (await page.getByRole('button', { name: 'Hint', exact: true }).boundingBox())!;
	expect(hint.x).toBeGreaterThan(ask.x + ask.width);
	const piano = (await page.getByRole('group', { name: 'Piano' }).boundingBox())!;
	expect(piano.y + piano.height).toBeLessThanOrEqual(390);
	expect(piano.height).toBeLessThanOrEqual(390 * 0.36 + 1);
	expect(piano.width).toBeGreaterThan(780);
}

test('a round fits a phone held sideways; on a touch screen without the app header until ‹', async ({ page, isMobile }) => {
	await page.goto('/');
	await waitForApp(page);
	await startRound(page, 'Reading notes', 1, isMobile);
	const header = page.getByRole('banner');
	// (Keel's AppHeader hides on touch screens only: a short desktop window keeps its bar)
	if (isMobile) await expect(header).toBeHidden();
	else await expect(header).toBeVisible();
	await expectFits(page);
	await page.getByRole('button', { name: 'Back to the menu' }).click();
	await expect(header).toBeVisible();
});

test('a lesson task fits too: its text beside the buttons', async ({ page }) => {
	await page.goto('/#/learn/keyboard/black-groups');
	await waitForApp(page);
	await page.getByRole('button', { name: 'Next', exact: true }).click();
	await expect(prompt(page)).toBeVisible();
	await expectFits(page);
	const text = (await page.getByText('Find a group of three.').boundingBox())!;
	const back = (await page.getByRole('button', { name: 'Back', exact: true }).boundingBox())!;
	expect(back.x).toBeGreaterThan(text.x + text.width);
});
