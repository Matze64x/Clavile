/** Statistics: points from practice rounds on the menu and the statistics page; the day settings. */
import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { fileAction, openSettings, waitForApp } from './app';

const FIXTURE = fileURLToPath(new URL('../fixtures/example.json', import.meta.url));

async function importFixture(page: Page) {
	await waitForApp(page);
	const chooser = page.waitForEvent('filechooser');
	await fileAction(page, 'Import');
	await (await chooser).setFiles(FIXTURE);
	await page.getByRole('dialog', { name: /^Import/ }).getByRole('button', { name: 'Import' }).click();
}

test('points from practice rounds show on the menu and in the statistics', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	const summary = page.getByRole('button', { name: /Statistics/ });
	await expect(summary).toContainText('0 points today');
	await expect(summary).toContainText('0 this week');
	await importFixture(page);
	// the fixture's finished 1-point keyboard round is from an earlier day: 1 point in total, none today
	await summary.click();
	await expect(page).toHaveURL(/#\/stats$/);
	const tabs = page.getByRole('navigation', { name: 'Sections' });
	await expect(tabs.getByRole('button', { name: 'Stats' })).toHaveAttribute('aria-current', 'page');
	const tiles = page.getByRole('region', { name: 'Points', exact: true });
	await expect(tiles).toContainText('0 today');
	await expect(tiles).toContainText('1 in total');
	const table = page.getByRole('region', { name: 'Per topic' });
	await expect(table.getByRole('row', { name: /The keyboard 1 point 1 1/ })).toBeVisible();
	// the chart: today is shown below it; tapping a day shows that one
	const chart = page.getByRole('region', { name: 'Points per day' });
	await expect(chart).toContainText('Today: 0 points, 0 rounds');
	await chart.getByRole('button').first().click();
	await expect(chart).not.toContainText('Today:');
	// no bar is wider than its day's column (a two-digit day label widened its bar on a phone)
	await page.setViewportSize({ width: 375, height: 700 });
	const tooWide = await chart.locator('.col').evaluateAll((cols) => cols.filter((c) => c.querySelector('.barline')!.getBoundingClientRect().width > c.getBoundingClientRect().width + 0.5).length);
	expect(tooWide).toBe(0);
	// a tab of its own: no ‹ back; Learn leads to the menu, Stats opens it again
	await expect(page.getByRole('button', { name: 'Back to the menu' })).toHaveCount(0);
	await tabs.getByRole('button', { name: 'Learn' }).click();
	await expect(summary).toBeVisible();
	await tabs.getByRole('button', { name: 'Stats' }).click();
	await expect(page).toHaveURL(/#\/stats$/);
});

test('the day and week start are set in Settings and come with the data', async ({ page }) => {
	await page.goto('/');
	await importFixture(page);
	const settings = await openSettings(page, 'Days');
	// the fixture's preferences: a day starts at 04:00, weeks on Monday
	await expect(settings.getByLabel('New day starts at')).toHaveValue('240');
	await settings.getByLabel('Week starts on').selectOption('7');
	await settings.getByRole('button', { name: 'Close', exact: true }).click();
	await page.reload();
	const again = await openSettings(page, 'Days');
	await expect(again.getByLabel('Week starts on')).toHaveValue('7');
});
