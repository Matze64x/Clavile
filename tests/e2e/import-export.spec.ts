import { expect, test, type Page } from '@playwright/test';
import { answerCurrent, backToMenu, card, closeSettings, continueButton, closeDialog, fileAction, noProfile, openCard, openSettings, openTopicSettings, prompt, shownRound, store, stored, type TopicName, undoImportButton, waitForApp } from './app';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import { EMPTY_DATA, serializeClavile, serializeWithoutRounds } from '../../src/core';

// (keel/sync is TypeScript in node_modules: Node loads it only through Vite)
const { hashText } = (await runnerImport<typeof import('keel/sync/core')>('keel/sync/core')).module;

const FIXTURE = fileURLToPath(new URL('../fixtures/example.json', import.meta.url));
const fixtureText = () => readFileSync(FIXTURE, 'utf8');

/** An exported file's data without the profile block Keel puts first (Keel 5f3215f), which names the profile */
function withoutProfile(text: string, profile: string) {
	const { profile: block, ...data } = JSON.parse(text) as { profile: { name: string } };
	expect(block.name).toBe(profile);
	return JSON.stringify(data);
}
const fixtureData = () => JSON.stringify(JSON.parse(fixtureText()));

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
	await closeDialog(dialog);
}

/** The menu without any rounds */
async function expectEmpty(page: Page) {
	await waitForApp(page);
	for (const topic of ['The keyboard', 'Scales'] as TopicName[]) {
		await expect(card(page, topic)).toBeVisible();
		await expect(continueButton(page, topic)).toHaveCount(0);
		await expect(card(page, topic)).not.toContainText('round');
	}
	await expect(page.getByRole('region', { name: 'Course' })).toContainText(/0 \/ \d+ steps/);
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
	// the banner offers to undo it (no info notice of its own besides)
	await expect(page.getByText('Imported.', { exact: true })).toHaveCount(1);
	await expect(undoImportButton(page)).toBeVisible();

	// the working copy survives a reload, with the file's settings (the keyboard's; Scales' are the defaults)
	await page.reload();
	await expectImported(page);
	await expectMistakes(page, 'The keyboard', 'Show the answer');
	await expectMistakes(page, 'Scales', 'Try again');

	// importing the same file again changes nothing
	await importFile(page, FIXTURE);
	await expect(dialog).toContainText('Nothing new');
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await expect(dialog).toBeHidden();

	// export gives back exactly the imported data (with its profile), under its name (kept across the reload)
	if (!test.info().project.use.hasTouch) {
		const download = page.waitForEvent('download');
		await fileAction(page, 'Export');
		const file = await download;
		expect(file.suggestedFilename()).toBe('example.json');
		expect(withoutProfile(readFileSync(await file.path(), 'utf8'), 'Mine')).toBe(fixtureData());
	}

	// the banner's undo restores the empty state, also after a reload
	await undoImportButton(page).click();
	await expectEmpty(page);
	await expect(undoImportButton(page)).toBeHidden();
	await page.reload();
	await expectEmpty(page);
	await expect(undoImportButton(page)).toBeHidden();
	const settings = await openSettings(page, 'Data');
	await expect(settings).not.toContainText('example.json');
});

test('a profile’s backup file whose profile is gone goes into a new profile, and says so', async ({ page }, testInfo) => {
	await page.goto('/');
	await expectEmpty(page);
	// (a backup is named by its data set's id: "<backup path> (<first 12 hex>).json")
	const path = testInfo.outputPath('clavile-backup (0123456789ab).json');
	writeFileSync(path, fixtureText());
	await importFile(page, path);
	const dialog = page.getByRole('dialog', { name: 'Import “clavile-backup (0123456789ab).json”' });
	await expect(dialog).toContainText('Into a new profile “Imported”');
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expectImported(page);
	const settings = await openSettings(page, 'Data');
	await expect(settings).toContainText('Imported');
	await expect(settings).toContainText('Mine');
	await closeSettings(page);
});

/** Exports the shown profile to a file (downloaded: not on touch screens) and returns its path */
async function exportTo(page: Page, path: string) {
	const download = page.waitForEvent('download');
	await fileAction(page, 'Export');
	await (await download).saveAs(path);
	return path;
}

/** The shown profile's name, as Settings' Data row shows it */
async function expectShownProfile(page: Page, name: string) {
	const settings = await openSettings(page);
	await expect(settings.getByRole('button', { name: 'Data', exact: true })).toHaveAccessibleDescription(name);
	await closeSettings(page);
}

test('a file without a profile (an older export) on a new install goes into a new profile “Imported”', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page, { profile: false });
	const chooser = page.waitForEvent('filechooser');
	await noProfile(page).getByRole('button', { name: 'import a backup' }).click();
	await (await chooser).setFiles(FIXTURE);
	const dialog = page.getByRole('dialog', { name: 'Import “example.json”' });
	await expect(dialog).toContainText('Into a new profile “Imported”');
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expectImported(page);
	await expectShownProfile(page, 'Imported');
});

test('an export brings its profile back by name after it was deleted; with the profile renamed, the import asks which name to keep', async ({ page }, testInfo) => {
	test.skip(testInfo.project.use.hasTouch === true, 'touch screens share the file instead of downloading it');
	await page.goto('/');
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await expectImported(page);
	const exported = await exportTo(page, testInfo.outputPath('mine.json'));
	expect(JSON.parse(readFileSync(exported, 'utf8'))).toMatchObject({ profile: { name: 'Mine' } });

	// renamed here: the import merges into it and offers both names
	const settings = await openSettings(page, 'Data');
	await settings.getByLabel('Profile', { exact: true }).fill('Practice');
	await settings.getByRole('button', { name: 'Rename' }).click();
	await expect(settings.getByRole('button', { name: 'Rename' })).toBeDisabled();
	await closeSettings(page);
	await importFile(page, exported);
	let dialog = page.getByRole('dialog', { name: 'Import “mine.json”' });
	await expect(dialog).toContainText('Merge into “Practice”');
	await expect(dialog).toContainText('Nothing new in this file.');
	await dialog.getByRole('radiogroup', { name: 'Name' }).getByText('Mine', { exact: true }).click();
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expect(dialog).toBeHidden();
	await expectShownProfile(page, 'Mine');

	// deleted: importing the export brings the profile back, by name
	const data = await openSettings(page, 'Data');
	await data.getByRole('button', { name: 'Delete…' }).click();
	await page.getByRole('dialog', { name: /^Delete (this profile|“.+”)\?$/ }).getByRole('button', { name: 'Delete', exact: true }).click();
	await closeSettings(page);
	const chooser = page.waitForEvent('filechooser');
	await noProfile(page).getByRole('button', { name: 'import a backup' }).click();
	await (await chooser).setFiles(exported);
	dialog = page.getByRole('dialog', { name: 'Import “mine.json”' });
	await expect(dialog).toContainText('Into a new profile “Mine”');
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expectImported(page);
	await expectShownProfile(page, 'Mine');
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
	await expect(page.getByRole('status').filter({ hasText: 'Exported' })).toBeVisible();
	const shared = await page.evaluate(() => (window as unknown as { shared: { name: string; text: string } }).shared);
	expect(shared.name).toBe('example.json');
	expect(withoutProfile(shared.text, 'Mine')).toBe(fixtureData());
});

test('if saving fails, nothing changes and the error is shown', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	// (once the profile is made: making it saves too)
	await page.evaluate(() => {
		IDBObjectStore.prototype.put = () => {
			throw new DOMException('The disk is full', 'QuotaExceededError');
		};
	});
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await expect(page.getByRole('alert').filter({ hasText: 'Something went wrong' })).toContainText('The disk is full');
	await expectEmpty(page);
	await expect(undoImportButton(page)).toBeHidden();
});

test('a broken file is refused with the reason', async ({ page }, testInfo) => {
	await page.goto('/');
	const broken = testInfo.outputPath('broken.json');
	writeFileSync(broken, fixtureText().replace('"hints": 0', '"hints": -1'));
	await importFile(page, broken);
	const dialog = page.getByRole('dialog');
	await expect(dialog).toContainText("can't be imported");
	await expect(dialog).toContainText('rounds[1].hints');
	await dialog.getByRole('button', { name: 'OK' }).click();
	await expectEmpty(page);
});

test('another tab sees the import', async ({ page, context }) => {
	await page.goto('/');
	await waitForApp(page);
	const other = await context.newPage();
	await other.goto('/');
	await expectEmpty(other);
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await expectImported(other);
});

/**
 * Stores a working copy directly, as if an earlier (or later) version of the app had saved it
 * (whole, with a stray round under its own key, which clearing must remove too)
 */
async function storeWorking(page: Page, working: string) {
	await store(page, { 'clavile-workspace-v1': { withoutRounds: working, fileName: null, revision: 5 }, 'clavile-round-v1:999': '{"id": "999"}' });
}

test('deleting the only profile asks first, deletes everything, with no undo; then the app asks for a new one', async ({ page }) => {
	await page.goto('/');
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await expectImported(page);

	// canceled: nothing happens (Clear data… is only for data that can't be read: Keel 2bdd3e9)
	const settings = await openSettings(page, 'Data');
	await expect(settings.getByRole('button', { name: 'Clear data…' })).toHaveCount(0);
	await settings.getByRole('button', { name: 'Delete…' }).click();
	const confirm = page.getByRole('dialog', { name: /^Delete (this profile|“.+”)\?$/ });
	await expect(confirm).toContainText('Deletes it on this device and on every device it syncs with.');
	await confirm.getByRole('button', { name: 'Cancel' }).click();
	await expect(confirm).toBeHidden();
	await expect(settings).toBeVisible();

	await settings.getByRole('button', { name: 'Delete…' }).click();
	await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
	await expect(confirm).toBeHidden();
	await closeSettings(page);
	// no profile left: the app asks for one, also after a restart; a new one starts empty
	await expect(noProfile(page)).toBeVisible();
	await page.reload();
	await waitForApp(page, { profile: false });
	await expect(noProfile(page)).toBeVisible();
	await expectEmpty(page);
});

test("data from a newer version: update the app, clearing isn't offered", async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await storeWorking(page, fixtureText().replace('"version": 2', '"version": 99'));
	await page.reload();
	await expect(page.getByRole('alert')).toContainText('newer version of Clavile');
	await expect(page.getByRole('alert')).not.toContainText('clear it');
	const settings = await openSettings(page, 'Data');
	await expect(settings.getByRole('button', { name: 'Clear data…' })).toHaveCount(0);
	await expect(settings.getByRole('button', { name: 'Delete…' })).toBeDisabled();
});

test('data stored before songs (format 1) still loads', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await storeWorking(page, fixtureText().replace('"version": 2', '"version": 1').replace(',\n\t"songs": []\n}', '\n}'));
	await page.reload();
	await expectImported(page);
	await expect(page.getByRole('alert')).toHaveCount(0);
});

test('stored data the app can no longer read (an old format) can be cleared to start over', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await storeWorking(page, fixtureText().replace('"version": 2', '"version": 0'));
	await page.reload();
	await expect(page.getByRole('alert')).toContainText("Your data can't be loaded");
	await expect(page.getByRole('alert')).toContainText('To start over, clear it in Settings.');

	const settings = await openSettings(page, 'Data');
	await expect(settings.getByRole('button', { name: 'Import' })).toBeDisabled();
	await settings.getByRole('button', { name: 'Clear data…' }).click();
	// (clearing unreadable data reloads the page: wait for that, or the checks below also have to
	// cover the loading, which a busy run can exceed)
	const reloaded = page.waitForEvent('load');
	await page.getByRole('dialog', { name: 'Clear data?' }).getByRole('button', { name: 'Clear data' }).click();
	await reloaded;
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

// The keys are on the users' devices: a typo in the workspace's options would read as lost data.
test('data stored under the literal keys (head, rounds, before import, a base) loads, and saves go back to them', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page, { profile: false });
	const text = fixtureText();
	const lines = text.split('\n').filter((l) => l.startsWith('\t\t{"id"')).map((l) => l.replace(/,$/, ''));
	const withoutRounds = text.replace(/\n\t"rounds": \[\n[\s\S]*?\n\t\],\n/, '\n\t"rounds": [],\n');
	const rounds = Object.fromEntries(lines.map((l) => [`clavile-round-v1:${JSON.parse(l).id}`, l]));
	expect(Object.keys(rounds).length).toBe(2);
	expect(withoutRounds).not.toContain('"id": "1001"');
	await store(page, {
		'clavile-workspace-v1': { withoutRounds, fileName: 'seeded.json', revision: 5 },
		...rounds,
		'clavile-before-import-v1': { working: serializeClavile(EMPTY_DATA), fileName: null },
		'clavile-base-v1:peer-1': { text, hash: hashText(text), previous: null },
	});
	await page.reload();
	await expectImported(page);
	// the stored file name is what Export suggests
	if (!test.info().project.use.hasTouch) {
		const download = page.waitForEvent('download');
		await fileAction(page, 'Export');
		expect((await download).suggestedFilename()).toBe('seeded.json');
	}
	await expect(undoImportButton(page)).toBeVisible();
	// the base is read (it's found, parses and its hash matches)
	const baseHash = await page.evaluate(() =>
		(window as never as { __clavileTest: { workspace: { transact(peer: string, change: (w: unknown, b: { hash: string } | null) => unknown): Promise<string | null> } } }).__clavileTest.workspace.transact('peer-1', (working, base) => ({ working, base, value: base?.hash ?? null })),
	);
	expect(baseHash).toBe(hashText(text));

	// undoing the import brings back the snapshot before it: everything goes, under the same keys
	await undoImportButton(page).click();
	await expectEmpty(page);
	const after = await stored(page);
	// (keel/log stores its lines under clavile-log-v1 2 s after one: there or not yet, by timing)
	expect(Object.keys(after).filter((k) => k !== 'clavile-log-v1').sort()).toEqual(['clavile-base-v1:peer-1', 'clavile-workspace-v1']);
	expect(after['clavile-workspace-v1']).toEqual({ withoutRounds: serializeWithoutRounds(EMPTY_DATA), fileName: null, revision: 6 });
	await page.reload();
	await expectEmpty(page);
});

// The same for sync (keel/sync, with Clavile's names): the phone's id and pairings, and when each
// device last synced; a typo in the names would lose the pairings
test('the phone’s pairings and last syncs load from their literal keys', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	const pcId = '00000000000000aa';
	const pairing = { pcId, name: 'Seeded PC', token: 'b'.repeat(64), pairedAt: Date.now() - 86_400_000, ip: '192.168.1.20', port: 47750, ufrag: 'ufrag', pass: 'pass', fingerprint: 'c'.repeat(64) };
	await store(page, { 'clavile-sync-v1': { device: { id: '0123456789abcdef', name: 'Seeded phone' }, pairings: [pairing] } });
	await page.evaluate((pcId) => localStorage.setItem('clavile-last-synced-v1', JSON.stringify({ [pcId]: Date.now() - 3 * 3_600_000 })), pcId);
	await page.reload();
	await waitForApp(page);
	const settings = await openSettings(page, 'Sync');
	await expect(settings.getByText('Seeded PC')).toBeVisible();
	await expect(settings).toContainText('synced 3 h ago');
	await expect(settings.getByLabel('Name', { exact: true })).toHaveValue('Seeded phone');
	// stored before Keel e1e70b7 (only ip and port): its address is the one known
	await settings.getByRole('button', { name: 'Details' }).click();
	await expect(settings.getByRole('group', { name: 'Details of Seeded PC' }).getByLabel('Address 1')).toHaveValue('192.168.1.20');
});

test('dismissing the import banner keeps the import, and the banner stays gone after a reload', async ({ page }) => {
	await page.goto('/');
	await importFile(page, FIXTURE);
	await page.getByRole('dialog', { name: 'Import “example.json”' }).getByRole('button', { name: 'Import' }).click();
	await expectImported(page);
	const banner = page.getByRole('status').filter({ hasText: 'Imported.' }).first();
	await expect(undoImportButton(page)).toBeVisible();
	await banner.getByRole('button', { name: 'Dismiss' }).click();
	await expect(undoImportButton(page)).toBeHidden();
	await expectImported(page);
	await page.reload();
	await expectImported(page);
	await expect(undoImportButton(page)).toBeHidden();
});
