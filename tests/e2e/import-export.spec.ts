import { expect, test, type Page } from '@playwright/test';
import { answerCurrent, backToMenu, card, continueButton, done, fileAction, openCard, openSettings, openTopicSettings, prompt, shownRound, startRound, type TopicName, waitForApp } from './app';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FIXTURE = fileURLToPath(new URL('../fixtures/example.json', import.meta.url));
const fixtureText = () => readFileSync(FIXTURE, 'utf8');

/** The menu as after importing the fixture: a Scales round to continue, a finished keyboard round (with a hint), a lesson done */
async function expectImported(page: Page, lessons = 1) {
	await openCard(page, 'Scales');
	await expect(continueButton(page, 'Scales')).toHaveText('Continue · 2 points');
	await openCard(page, 'The keyboard');
	await expect(card(page, 'The keyboard')).toContainText('1 round');
	await expect(card(page, 'The keyboard').getByRole('button', { name: new RegExp(`^Lessons · ${lessons} / \\d+$`) })).toBeVisible();
}

/** Expects a topic's "After a wrong answer" setting */
async function expectMistakes(page: Page, topic: TopicName, label: 'Try again' | 'Show the answer') {
	const dialog = await openTopicSettings(page, topic);
	await expect(dialog.getByRole('radiogroup', { name: 'After a wrong answer' }).getByLabel(label, { exact: true })).toBeChecked();
	await done(dialog);
}

/** The menu without any rounds */
async function expectEmpty(page: Page) {
	for (const topic of ['The keyboard', 'Scales'] as TopicName[]) {
		await expect(card(page, topic)).toBeVisible();
		await expect(continueButton(page, topic)).toHaveCount(0);
		await expect(card(page, topic)).not.toContainText('round');
	}
	await expect(page.getByRole('region', { name: 'Course' })).toContainText(/0 \/ \d+ lessons/);
}

async function importFile(page: Page, path: string) {
	// shortcuts and buttons work only once the data is loaded
	await waitForApp(page);
	const chooser = page.waitForEvent('filechooser');
	await fileAction(page, 'Import');
	await (await chooser).setFiles(path);
}

test('import, persist, export and undo', async ({ page }) => {
	await page.goto('/');
	await expectEmpty(page);

	await importFile(page, FIXTURE);
	const dialog = page.getByRole('dialog', { name: 'Import “example.json”' });
	await expect(dialog).toContainText('Practice rounds: 2 added');
	await expect(dialog).toContainText('Settings: 1 topic changed');
	await expect(dialog).toContainText('Lessons: 1 completed');
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expectImported(page);

	// the working copy survives a reload, with the file's settings (the keyboard's; Scales' are the defaults)
	await page.reload();
	await expectImported(page);
	await expectMistakes(page, 'The keyboard', 'Show the answer');
	await expectMistakes(page, 'Scales', 'Try again');
	const global = await openSettings(page);
	await expect(global).toContainText('Last file: example.json');
	await done(global);

	// importing the same file again changes nothing
	await importFile(page, FIXTURE);
	await expect(dialog).toContainText('Nothing new');
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await expect(dialog).toBeHidden();

	// export gives back exactly the imported file
	if (!test.info().project.use.hasTouch) {
		const download = page.waitForEvent('download');
		await fileAction(page, 'Export');
		const file = await download;
		expect(file.suggestedFilename()).toBe('example.json');
		expect(readFileSync(await file.path(), 'utf8')).toBe(fixtureText());
	}

	// undo restores the empty state, also after a reload
	await fileAction(page, 'Undo import');
	await expectEmpty(page);
	await page.reload();
	await expectEmpty(page);
	const settings = await openSettings(page);
	await expect(settings).not.toContainText('example.json');
	await expect(settings.getByRole('button', { name: 'Undo import' })).toBeHidden();
});

test('a move made after importing is in the export, and another device gets it from that file', async ({ page, browser }, testInfo) => {
	test.skip(testInfo.project.use.hasTouch === true, 'touch screens share the file instead (below)');
	await page.goto('/');
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await openCard(page, 'Scales');
	await continueButton(page, 'Scales').click();
	// (the fixture's round has two answers already)
	await expect(page.getByText('3 / 10')).toBeVisible();
	await answerCurrent(page);
	const { questions } = await shownRound(page);
	await backToMenu(page);

	const download = page.waitForEvent('download');
	await fileAction(page, 'Export');
	const exported = testInfo.outputPath('exported.json');
	await (await download).saveAs(exported);
	expect(readFileSync(exported, 'utf8')).not.toBe(fixtureText());

	const other = await (await browser.newContext()).newPage();
	await other.goto('/');
	await importFile(other, exported);
	await expect(other.getByRole('dialog')).toContainText('Practice rounds: 2 added');
	await other.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await openCard(other, 'Scales');
	await continueButton(other, 'Scales').click();
	await expect(other.getByText('4 / 10')).toBeVisible();
	await expect(prompt(other)).toHaveText(questions[3]!.prompt);
	await other.context().close();
});

test('on touch screens, export hands the file to the share sheet', async ({ page }) => {
	await page.addInitScript(() => {
		const original = window.matchMedia.bind(window);
		window.matchMedia = (query: string) => (query === '(pointer: coarse)' ? ({ matches: true } as MediaQueryList) : original(query));
		Object.assign(navigator, {
			canShare: () => true,
			share: async ({ files }: { files: File[] }) => {
				const file = files[0]!;
				(window as unknown as { shared: unknown }).shared = { name: file.name, text: await file.text() };
			},
		});
	});
	await page.goto('/');
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await fileAction(page, 'Export');
	await expect(page.getByRole('status')).toContainText('Exported');
	const shared = await page.evaluate(() => (window as unknown as { shared: { name: string; text: string } }).shared);
	expect(shared).toEqual({ name: 'example.json', text: fixtureText() });
});

test('if saving fails, nothing changes and the error is shown', async ({ page }) => {
	await page.addInitScript(() => {
		IDBObjectStore.prototype.put = () => {
			throw new DOMException('The disk is full', 'QuotaExceededError');
		};
	});
	await page.goto('/');
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await expect(page.getByRole('alert').filter({ hasText: 'Something went wrong' })).toContainText('The disk is full');
	await expectEmpty(page);
	await expect((await openSettings(page)).getByRole('button', { name: 'Undo import' })).toBeHidden();
});

test('a broken file is refused with the reason', async ({ page }, testInfo) => {
	await page.goto('/');
	const broken = testInfo.outputPath('broken.json');
	writeFileSync(broken, fixtureText().replace('"hints": 0', '"hints": -1'));
	await importFile(page, broken);
	const dialog = page.getByRole('dialog');
	await expect(dialog).toContainText("can't be imported");
	await expect(dialog).toContainText('games[1].hints');
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expectEmpty(page);
});

test('another tab sees the import', async ({ page, context }) => {
	await page.goto('/');
	const other = await context.newPage();
	await other.goto('/');
	await expectEmpty(other);
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await expectImported(other);
});

/** Writes values straight into the app's storage (IndexedDB), by key */
async function store(page: Page, values: Record<string, unknown>) {
	await page.evaluate(async (values) => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const request = indexedDB.open('keyval-store');
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		const transaction = db.transaction('keyval', 'readwrite');
		for (const [key, value] of Object.entries(values)) transaction.objectStore('keyval').put(value, key);
		await new Promise((resolve) => (transaction.oncomplete = resolve));
	}, values);
}

/**
 * Stores a working copy directly, as if an earlier (or later) version of the app had saved it
 * (whole, with a stray game under its own key, which clearing must remove too)
 */
async function storeWorking(page: Page, working: string) {
	await store(page, { 'clavile-workspace-v2': { withoutGames: working, fileName: null, revision: 5 }, 'clavile-game-v2:999': '{"id": "999"}' });
}

test('clear data: asks first, deletes everything here, with no undo; not while syncing', async ({ page }) => {
	await page.goto('/');
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await expectImported(page);

	// cancelled: nothing happens
	let settings = await openSettings(page);
	await settings.getByRole('button', { name: 'Clear data…' }).click();
	const confirm = page.getByRole('dialog', { name: 'Clear data?' });
	await confirm.getByRole('button', { name: 'Cancel' }).click();
	await expect(confirm).toBeHidden();
	await expect(settings).toBeVisible();

	// not while sync is on
	await page.getByRole('switch', { name: 'Sync' }).evaluate((s: HTMLInputElement) => s.click());
	await expect(settings.getByRole('button', { name: 'Clear data…' })).toBeDisabled();
	await expect(settings).toContainText('To clear the data, turn off sync first.');
	await page.getByRole('switch', { name: 'Sync' }).evaluate((s: HTMLInputElement) => s.click());

	await settings.getByRole('button', { name: 'Clear data…' }).click();
	await confirm.getByRole('button', { name: 'Clear data' }).click();
	await expect(settings).toBeHidden();
	await expect(page.getByRole('status')).toContainText('Cleared the data on this device.');
	await expectEmpty(page);
	// it stays cleared after a restart
	await page.reload();
	await expectEmpty(page);
	settings = await openSettings(page);
	await expect(settings).not.toContainText('Last file:');
});

test("data from a newer version: update the app, clearing isn't offered", async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await storeWorking(page, fixtureText().replace('"version": 1', '"version": 99'));
	await page.reload();
	await expect(page.getByRole('alert')).toContainText('newer version of Clavile');
	await expect(page.getByRole('alert')).not.toContainText('clear it');
	const settings = await openSettings(page);
	await expect(settings.getByRole('button', { name: 'Clear data…' })).toBeDisabled();
});

test('stored data the app can no longer read (an old format) can be cleared to start over', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await storeWorking(page, fixtureText().replace('"version": 1', '"version": 0'));
	await page.reload();
	await expect(page.getByRole('alert')).toContainText("Your data can't be loaded");
	await expect(page.getByRole('alert')).toContainText('To start over, clear it in Settings.');

	const settings = await openSettings(page);
	await expect(settings.getByRole('button', { name: 'Import' })).toBeDisabled();
	await settings.getByRole('button', { name: 'Clear data…' }).click();
	await page.getByRole('dialog', { name: 'Clear data?' }).getByRole('button', { name: 'Clear data' }).click();
	await expectEmpty(page);
	await expect(page.getByRole('alert')).toHaveCount(0);
	await page.reload();
	await expectEmpty(page);
	await expect(page.getByRole('alert')).toHaveCount(0);
	// and it works again
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await expectImported(page);
});

test('data stored by the app before rounds had their own keys is taken over, and stored the new way', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await store(page, { 'clavile-workspace-v1': { current: { working: fixtureText(), fileName: 'old.json' }, beforeImport: null, revision: 7 } });
	await page.reload();
	await expectImported(page);
	// the first change stores everything the new way (and drops the old value)
	await startRound(page, 'The keyboard');
	await backToMenu(page);
	await page.reload();
	await openCard(page, 'The keyboard');
	await expect(continueButton(page, 'The keyboard')).toBeVisible();
	await openCard(page, 'Scales');
	await expect(continueButton(page, 'Scales')).toBeVisible();
	const keys = await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve) => (indexedDB.open('keyval-store').onsuccess = (e) => resolve((e.target as IDBOpenDBRequest).result)));
		const request = db.transaction('keyval').objectStore('keyval').getAllKeys();
		return new Promise<string[]>((resolve) => (request.onsuccess = () => resolve((request.result as string[]).filter((k) => k.startsWith('clavile-') && !k.includes('stock')))));
	});
	expect(keys.filter((k) => k.startsWith('clavile-game-v2:')).length).toBe(3);
	expect(keys).toContain('clavile-workspace-v2');
	expect(keys).not.toContain('clavile-workspace-v1');
});
