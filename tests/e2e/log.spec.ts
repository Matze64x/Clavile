/** The diagnostics log (keel/log): "Copy log" in Settings puts its text on the clipboard. */
import { expect, test } from '@playwright/test';
import { openSettings, waitForApp } from './app';

test('"Copy log" in Settings copies the log: a header and the lines logged', async ({ page }, testInfo) => {
	await page.goto('/');
	await waitForApp(page);
	await page.evaluate(() => (window as unknown as { __clavileTest: { log: { info(area: string, message: string): void } } }).__clavileTest.log.info('test', 'On the clipboard'));
	const settings = await openSettings(page);
	await settings.getByRole('button', { name: 'Copy log' }).click();
	await expect(page.getByText('Log copied. Paste it into a message.')).toBeVisible();
	// (WebKit doesn't let a page read the clipboard)
	if (testInfo.project.name === 'iphone') return;
	const clipboard = await page.evaluate(() => navigator.clipboard.readText());
	expect(clipboard).toMatch(/^Clavile log, copied \d{4}-\d\d-\d\d /);
	expect(clipboard).toMatch(/\nVersion: \S+/);
	expect(clipboard).toContain(' info  test  On the clipboard\n');
});
