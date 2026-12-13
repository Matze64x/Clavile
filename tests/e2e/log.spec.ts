/** The diagnostics log (keel/log): "Copy log" in Settings puts its text on the clipboard. */
import { expect, test } from '@playwright/test';
import { openSettings, waitForApp } from './app';

test('"Copy log" in Settings copies the log: a header and the lines logged', async ({ page }, testInfo) => {
	await page.goto('/');
	await waitForApp(page);
	await page.evaluate(() => (window as unknown as { __clavileTest: { log: { info(area: string, message: string): void } } }).__clavileTest.log.info('test', 'On the clipboard'));
	const settings = await openSettings(page, 'App');
	await settings.getByRole('button', { name: 'Copy log' }).click();
	const notice = page.getByText('Log copied. Paste it into a message.');
	await expect(notice).toBeVisible();
	// really on screen, not under the open dialog (a modal is in the top layer)
	await expect(notice).toBeInViewport();
	await expect.poll(() => notice.evaluate((el) => {
		const r = el.getBoundingClientRect();
		const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
		return !!top && (el.contains(top) || top.contains(el));
	})).toBe(true);
	// (WebKit doesn't let a page read the clipboard)
	if (testInfo.project.name === 'iphone') return;
	const clipboard = await page.evaluate(() => navigator.clipboard.readText());
	expect(clipboard).toMatch(/^Clavile log, copied \d{4}-\d\d-\d\d /);
	expect(clipboard).toMatch(/\nVersion: \S+/);
	expect(clipboard).toContain(' info  test  On the clipboard\n');
});
