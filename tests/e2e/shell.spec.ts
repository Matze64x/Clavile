/**
 * The parts every app shares (Keel's "shared look and flows"): the theme setting, the top bar and
 * the keyboard shortcuts on a computer.
 */
import { expect, test, type Page } from '@playwright/test';
import { openSettings, showSection, waitForApp } from './app';

/** The page's color (computed: the build minifies the tokens' hex) */
const bg = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
const theme = (page: Page) => page.evaluate(() => document.documentElement.dataset['theme']);

test('dark colors apply under the system dark mode with Automatic', async ({ browser }) => {
	const context = await browser.newContext({ colorScheme: 'dark' });
	const page = await context.newPage();
	await page.goto('/');
	await waitForApp(page);
	expect(await theme(page)).toBe('dark');
	expect(await bg(page)).toBe('rgb(0, 0, 0)');
	// (the piano's tokens are dark too)
	expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--key-white').trim())).toBe('#e9e6df');
	await context.close();
});

test('the theme setting overrides the system, on this device, after a reload too', async ({ browser }) => {
	const context = await browser.newContext({ colorScheme: 'dark' });
	const page = await context.newPage();
	await page.goto('/');
	await waitForApp(page);
	const dialog = await openSettings(page);
	// Appearance is the menu's first section; then Clavile's own, then Keel's
	await expect(dialog.locator('.settings-entry .title')).toHaveText(['Appearance', 'Days', 'Piano', 'Sync', 'Data', 'App']);
	await showSection(dialog, 'Appearance');
	const choice = dialog.getByRole('radiogroup', { name: 'Theme' });
	await expect(choice.getByRole('radio', { name: 'Automatic' })).toBeChecked();
	await choice.getByText('Light', { exact: true }).click();
	await expect.poll(() => theme(page)).toBe('light');
	expect(await bg(page)).toBe('rgb(247, 245, 239)');
	await page.reload();
	await waitForApp(page);
	expect(await theme(page)).toBe('light');
	await page.emulateMedia({ colorScheme: 'light' });
	const again = await openSettings(page, 'Appearance');
	await again.getByRole('radiogroup', { name: 'Theme' }).getByText('Dark', { exact: true }).click();
	await expect.poll(() => theme(page)).toBe('dark');
	await again.getByRole('radiogroup', { name: 'Theme' }).getByText('Automatic', { exact: true }).click();
	await expect.poll(() => theme(page)).toBe('light');
	await context.close();
});

test('the keyboard: ? help, Mod+, Settings, g <letter> tabs, Escape back, n new song, Mod+Z undo', async ({ page, isMobile }) => {
	test.skip(isMobile, 'shortcuts are for a keyboard');
	await page.goto('/');
	await waitForApp(page);
	await page.keyboard.press('?');
	const help = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
	await expect(help).toContainText('Settings');
	await page.keyboard.press('Escape');
	await expect(help).toBeHidden();
	await page.keyboard.press('ControlOrMeta+,');
	await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
	await page.keyboard.press('Escape');

	const tabs = page.getByRole('navigation', { name: 'Sections' });
	await page.keyboard.press('g');
	await page.keyboard.press('s');
	await expect(page).toHaveURL(/#\/stats$/);
	await page.keyboard.press('g');
	await page.keyboard.press('m');
	await expect(page).toHaveURL(/#\/songs$/);
	await expect(tabs.getByRole('button', { name: 'Songs' })).toHaveAttribute('aria-current', 'page');

	// n: a new song (in the editor); deleting it and undoing with the keyboard
	await page.keyboard.press('n');
	await expect(page).toHaveURL(/#\/song\/\d+\/edit$/);
	await page.getByRole('button', { name: 'Back to the songs' }).click();
	await page.getByRole('button', { name: 'Play along with Untitled song' }).click();
	await expect(page).toHaveURL(/#\/song\/\d+$/);
	await page.keyboard.press('Escape');
	await expect(page).toHaveURL(/#\/songs$/);
	await page.getByRole('button', { name: 'Edit Untitled song' }).click();
	await page.getByRole('button', { name: 'More', exact: true }).click();
	await page.getByRole('menuitem', { name: 'Delete this song' }).click();
	await expect(page.getByRole('button', { name: 'Play along with Untitled song' })).toHaveCount(0);
	await page.keyboard.press('ControlOrMeta+z');
	await expect(page.getByRole('button', { name: 'Play along with Untitled song' })).toBeVisible();

	// Escape leads back from a screen below a tab, like its ‹
	await page.keyboard.press('g');
	await page.keyboard.press('l');
	await page.getByRole('button', { name: /Learning plan/ }).click();
	await expect(page).toHaveURL(/#\/plan$/);
	await page.keyboard.press('Escape');
	await expect(page).not.toHaveURL(/#\/plan$/);
});

test('Settings → "Open-source licenses" shows the third-party notices, with the icon clef', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	const settings = await openSettings(page, 'App');
	await settings.getByRole('button', { name: 'Open-source licenses' }).click();
	const dialog = page.getByRole('dialog', { name: 'Open-source licenses' });
	await expect(dialog).toContainText('Third-party software in Clavile');
	await expect(dialog).toContainText('G clef (Wikimedia Commons, File:GClef.svg)');
});

test('Settings’ Piano row shows whether the sound is on; the switch turns it off, on this device after a reload too', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	const dialog = await openSettings(page);
	const row = dialog.getByRole('button', { name: 'Piano', exact: true });
	await expect(row).toHaveAccessibleDescription('Sound on');
	await showSection(dialog, 'Piano');
	await dialog.getByRole('switch', { name: 'Sound' }).uncheck();
	await dialog.getByRole('button', { name: 'Settings', exact: true }).click();
	await expect(row).toHaveAccessibleDescription('Sound off');
	await page.reload();
	await waitForApp(page);
	await expect((await openSettings(page)).getByRole('button', { name: 'Piano', exact: true })).toHaveAccessibleDescription('Sound off');
});
