/**
 * The desktop app's files (import, export, the backup file), run in a normal browser against a
 * fake Tauri backend: an in-memory "disk" (kept in sessionStorage, so it survives reloads like a
 * real disk), file dialogs that return a configured path, and a window whose closing the test
 * requests like the user would. Matches @tauri-apps/api 2.x's IPC (invoke, transformCallback,
 * plugin:event|listen, plugin:dialog|open/save/message, plugin:window|destroy), and Keel's
 * keel-settings.json (keel_settings_read/_write) and updater status.
 */
import { expect, test, type Page } from '@playwright/test';
import { answerCurrent, closeSettings, continueButton, fileAction, noProfile, openCard, openSettings, pianoKey, prompt, showSection, shownRound, startRound, undoImportButton, waitForApp } from './app';
import { octaveOf, pianoKeyName } from '../../src/music/notes';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FIXTURE = readFileSync(fileURLToPath(new URL('../fixtures/example.json', import.meta.url)), 'utf8');
const FILE = '/home/user/Sync/clavile.json';
const BACKUP = '/home/user/Backups/clavile-backup.json';
/** The backup path as Settings shows it: a profile with a data set backs up to "<path> (<its id's first 12 hex>).json" (Keel 51ff5f3) */
const SHOWN_BACKUP = /\/home\/user\/Backups\/clavile-backup( \([0-9a-f]{12}\))?\.json/;

interface Fake {
	disk: Record<string, string>;
	/** Binary files (MIDI), as byte values */
	bytes: Record<string, number[]>;
	writes: string[];
	dialogPath: string | null;
	/** How many file dialogs were shown */
	dialogs: number;
	failWrites: boolean;
	destroyed: boolean;
	/** The answer to the next "replace?" question */
	replace: boolean;
	asked: string[];
	/** keel-settings.json's text (null: not there yet, as before Keel's settings) */
	keelFile: string | null;
	/** What was written to keel-settings.json, in order */
	keelWrites: string[];
	/** Whether the Rust side has Keel's settings commands (false: they reject, as an older crate) */
	keelSettings: boolean;
	/** Whether the Rust side reports an installed copy that updates itself (the Updates choice shows) */
	updater: boolean;
	fire(event: string): void;
	save(): void;
}

async function installFakeTauri(page: Page) {
	await page.addInitScript(
		({ file, content }) => {
			const stored = sessionStorage.getItem('fake');
			const callbacks: Record<number, (payload: unknown) => void> = {};
			const listeners = new Map<number, string>();
			let nextId = 1;
			const fake = {
				disk: { [file]: content } as Record<string, string>,
				bytes: {} as Record<string, number[]>,
				writes: [] as string[],
				dialogPath: file as string | null,
				dialogs: 0,
				failWrites: false,
				destroyed: false,
				replace: true,
				asked: [] as string[],
				keelFile: null as string | null,
				keelWrites: [] as string[],
				keelSettings: true,
				updater: false,
				...(stored ? JSON.parse(stored) : {}),
				fire: (event: string) => listeners.forEach((name, id) => name === event && callbacks[id]?.({ event, id, payload: null })),
				save: () => sessionStorage.setItem('fake', JSON.stringify(fake)),
			};
			const commands: Record<string, (args: Record<string, unknown>, options?: { headers?: Record<string, string> }) => unknown> = {
				'plugin:dialog|open': () => (fake.dialogs++, fake.save(), fake.dialogPath),
				'plugin:dialog|save': () => (fake.dialogs++, fake.save(), fake.dialogPath),
				// `ask` (Yes/No buttons)
				'plugin:dialog|message': ({ message }) => {
					fake.asked.push(message as string);
					fake.save();
					return fake.replace ? 'Yes' : 'No';
				},
				file_exists: ({ path }) => fake.disk[path as string] !== undefined || fake.bytes[path as string] !== undefined,
				// as the Rust side: raw bytes both ways (a raw response is an ArrayBuffer in the page; the path in a header)
				read_file_bytes: ({ path }) => {
					const bytes = fake.bytes[path as string];
					if (bytes === undefined) throw `Can't read ${path}: No such file or directory`;
					return new Uint8Array(bytes).buffer;
				},
				write_file_bytes: (body, options) => {
					fake.bytes[decodeURIComponent(options!.headers!['path']!)] = [...(body as unknown as Uint8Array)];
					fake.save();
				},
				read_file: ({ path }) => {
					const text = fake.disk[path as string];
					if (text === undefined) throw `Can't read ${path}: No such file or directory`;
					return text;
				},
				write_file: ({ path, contents }) => {
					if (fake.failWrites) throw `Can't write ${path}: No space left on device`;
					fake.disk[path as string] = contents as string;
					fake.writes.push(path as string);
					fake.save();
				},
				data_location: () => ['/home/me/Clavile-data', true],
				keel_settings_read: () => {
					if (!fake.keelSettings) throw 'unknown command keel_settings_read';
					return fake.keelFile;
				},
				keel_settings_write: ({ text }) => {
					if (!fake.keelSettings) throw 'unknown command keel_settings_write';
					fake.keelFile = text as string;
					fake.keelWrites.push(text as string);
					fake.save();
				},
				updater_status: () => {
					if (!fake.updater) throw 'unknown command updater_status';
					return { mode: 'installed', version: '2026.1210.1', problem: null };
				},
				updater_check: () => null,
				'plugin:event|listen': ({ event, handler }) => (listeners.set(handler as number, event as string), handler),
				'plugin:event|unlisten': ({ eventId }) => void listeners.delete(eventId as number),
				'plugin:window|destroy': () => {
					fake.destroyed = true;
					fake.save();
				},
			};
			Object.assign(window, {
				fake,
				__TAURI_INTERNALS__: {
					metadata: { currentWindow: { label: 'main' }, currentWebview: { windowLabel: 'main', label: 'main' } },
					invoke: async (cmd: string, args: Record<string, unknown>, options?: { headers?: Record<string, string> }) => {
						const command = commands[cmd];
						if (!command) throw `unknown command ${cmd}`;
						return command(args, options);
					},
					transformCallback: (callback: (payload: unknown) => void) => {
						const id = nextId++;
						callbacks[id] = callback;
						return id;
					},
				},
				__TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => undefined },
			});
		},
		{ file: FILE, content: FIXTURE },
	);
}

/** Runs `change` on the fake (in the page) and saves it */
async function onFake(page: Page, change: string, arg: unknown = null) {
	await page.evaluate(
		({ change, arg }) => {
			const fake = (window as unknown as { fake: Fake }).fake;
			new Function('fake', 'arg', change)(fake, arg);
			fake.save();
		},
		{ change, arg },
	);
}
const fakeState = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify((window as unknown as { fake: Fake }).fake)) as Fake);
/**
 * How many questions of the fixture's unfinished Scales round are answered in a file on the fake
 * disk (null: no such file). The fixture's has 2; every move here adds one.
 */
const answersIn = async (page: Page, path: string) => {
	const text = (await fakeState(page)).disk[path];
	if (text === undefined) return null;
	const round = (JSON.parse(text) as { rounds: { id: string; progress: string }[] }).rounds.find((g) => g.id === '1002')!;
	return round.progress.length;
};

/** The backup file written last (the shown profile's: its path has the profile's id), or null */
const backupFile = async (page: Page) => [...(await fakeState(page)).writes].reverse().find((p) => SHOWN_BACKUP.test(p)) ?? null;

/** `answersIn` the shown profile's backup file */
const answersInBackup = async (page: Page) => {
	const path = await backupFile(page);
	return path === null ? null : answersIn(page, path);
};

async function importFile(page: Page) {
	await fileAction(page, 'Import');
	const dialog = page.getByRole('dialog', { name: 'Import “clavile.json”' });
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expect(dialog).toBeHidden();
	await openCard(page, 'Scales');
	await expect(continueButton(page, 'Scales')).toBeVisible();
}

async function chooseBackup(page: Page) {
	await onFake(page, 'fake.dialogPath = arg', BACKUP);
	await (await openSettings(page, 'Data')).getByRole('button', { name: 'Choose…' }).click();
	await expect(page.getByRole('dialog', { name: 'Settings' })).toContainText(SHOWN_BACKUP);
	await closeSettings(page);
}

/**
 * A change: an answer in the fixture's Scales round (opened from the menu if need be); with the
 * keyboard, since a backup error floats over the piano
 */
async function move(page: Page) {
	if (!(await prompt(page).isVisible())) {
		await openCard(page, 'Scales');
		await continueButton(page, 'Scales').click();
	}
	await answerCurrent(page, 'keyboard');
}

test.skip(({ hasTouch }) => hasTouch === true, 'the desktop app');

test.beforeEach(async ({ page }) => {
	await installFakeTauri(page);
	await page.goto('/');
	await waitForApp(page);
});

test('import with a preview, and export where the user chooses', async ({ page }) => {
	await importFile(page);
	await expect(undoImportButton(page)).toBeVisible();

	await move(page);
	await onFake(page, 'fake.dialogPath = arg', '/home/user/export');
	await fileAction(page, 'Export');
	await expect(page.getByRole('status')).toContainText('Exported.');
	// the extension is added
	expect(await answersIn(page, '/home/user/export.json')).toBe(3);
});

test('a canceled dialog changes nothing', async ({ page }) => {
	await onFake(page, 'fake.dialogPath = null');
	await fileAction(page, 'Import');
	await fileAction(page, 'Export');
	// (both dialogs were shown and answered, and nothing followed)
	await expect.poll(async () => (await fakeState(page)).dialogs).toBe(2);
	await expect(page.getByRole('dialog')).toBeHidden();
	expect((await fakeState(page)).writes).toEqual([]);
});

test('the backup file: written when chosen, after changes, and when the window closes', async ({ page }) => {
	await importFile(page);
	await chooseBackup(page);
	// written right away
	expect(await answersInBackup(page)).toBe(2);

	// a few seconds after a change
	await move(page);
	expect(await answersInBackup(page)).toBe(2);
	await expect.poll(() => answersInBackup(page), { timeout: 8000 }).toBe(3);

	// closing writes a pending backup at once, then closes the window
	await move(page);
	await page.evaluate(() => (window as unknown as { fake: Fake }).fake.fire('tauri://close-requested'));
	await expect.poll(async () => (await fakeState(page)).destroyed).toBe(true);
	expect(await answersInBackup(page)).toBe(4);
	// the original file was only read
	expect((await fakeState(page)).writes.filter((p) => p === FILE)).toEqual([]);
});

test('a failing backup shows, and the next change tries again', async ({ page }) => {
	// (waits on purpose: the backup is written seconds after each change)
	test.slow();
	await importFile(page);
	await chooseBackup(page);
	await onFake(page, 'fake.failWrites = true');
	await move(page);
	await expect(page.getByRole('alert')).toContainText("The backup file couldn't be written: Can't write", { timeout: 8000 });

	// it stays until dismissed or fixed
	await page.waitForTimeout(6500);
	await expect(page.getByRole('alert')).toBeVisible();
	await page.getByRole('alert').getByRole('button', { name: 'Dismiss' }).click();
	await expect(page.getByRole('alert')).toBeHidden();
	await move(page);
	await expect(page.getByRole('alert')).toBeVisible({ timeout: 8000 });

	await onFake(page, 'fake.failWrites = false');
	await move(page);
	await expect(page.getByRole('alert')).toBeHidden({ timeout: 8000 });
	expect(await answersInBackup(page)).toBe(5);
});

test('changes made before restarting are backed up after the restart', async ({ page }) => {
	await importFile(page);
	await chooseBackup(page);
	await onFake(page, 'fake.failWrites = true');
	await move(page);
	await onFake(page, 'fake.failWrites = false');
	await page.reload();
	await expect.poll(() => answersInBackup(page), { timeout: 8000 }).toBe(3);
});

test('the backup can be turned off', async ({ page }) => {
	await importFile(page);
	await chooseBackup(page);
	const settings = await openSettings(page, 'Data');
	await settings.getByRole('button', { name: 'Turn off' }).click();
	await expect(settings.getByRole('button', { name: 'Choose…' })).toBeVisible();
	await closeSettings(page);
	const writes = (await fakeState(page)).writes.length;
	await move(page);
	// (the backup would be written 3 s after the change)
	await page.waitForTimeout(4500);
	expect((await fakeState(page)).writes.length).toBe(writes);
});

test('the settings say where the app keeps its data', async ({ page }) => {
	await openSettings(page, 'Data');
	await expect(page.getByRole('dialog')).toContainText('Data folder (portable)');
	await expect(page.getByRole('dialog')).toContainText('/home/me/Clavile-data');
});

test('a backup is no export: importing the exported file later keeps the changes made since', async ({ page }) => {
	await importFile(page);
	await chooseBackup(page);
	await move(page);
	await onFake(page, 'fake.dialogPath = arg', '/home/user/Sync/phone.json');
	await fileAction(page, 'Export');
	await expect(page.getByRole('status')).toContainText('Exported.');

	await move(page);
	await move(page);
	await expect.poll(() => answersInBackup(page), { timeout: 8000 }).toBe(5);
	// the phone's file comes back unchanged: the answers given since stay
	await fileAction(page, 'Import');
	const dialog = page.getByRole('dialog', { name: 'Import “phone.json”' });
	await expect(dialog).toContainText('Nothing new');
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByText('6 / 10')).toBeVisible();
	await page.reload();
	await expect(page.getByText('6 / 10')).toBeVisible();
});

test('closing while a change is still being saved backs it up', async ({ page }) => {
	await importFile(page);
	await chooseBackup(page);
	await openCard(page, 'Scales');
	await continueButton(page, 'Scales').click();
	// (the round's questions are scales to play: all keys but the last now, the last with the close)
	const { questions, progress } = await shownRound(page);
	const answer = questions[progress.length]!.answer;
	if (answer.type !== 'keys') throw new Error('expected a scale to play');
	for (const key of answer.keys.slice(0, -1)) await pianoKey(page, key).click();
	const last = answer.keys.at(-1)!;
	await page.evaluate((label) => {
		// (a click without a pointer press: the piano takes it as Enter on the key)
		(document.querySelector(`[aria-label="Piano"] button[aria-label="${label}"]`) as HTMLButtonElement).click();
		(window as unknown as { fake: Fake }).fake.fire('tauri://close-requested');
	}, `${pianoKeyName(last)}${octaveOf(last)}`);
	await expect.poll(async () => (await fakeState(page)).destroyed).toBe(true);
	expect(await answersInBackup(page)).toBe(3);
});

test('a name typed without .json still asks before replacing that file', async ({ page }) => {
	await importFile(page);
	await onFake(page, 'fake.disk["/home/user/Sync/phone.json"] = "keep me"; fake.dialogPath = "/home/user/Sync/phone"; fake.replace = false');
	await fileAction(page, 'Export');
	await expect.poll(async () => (await fakeState(page)).asked).toEqual(['phone.json already exists. Replace it?']);
	expect((await fakeState(page)).disk['/home/user/Sync/phone.json']).toBe('keep me');

	await onFake(page, 'fake.replace = true');
	await fileAction(page, 'Export');
	await expect.poll(() => answersIn(page, '/home/user/Sync/phone.json')).toBe(2);
});

test('deleting the profile leaves the backup file as it was', async ({ page }) => {
	// (waits on purpose: the backup is written seconds after a change)
	test.slow();
	await importFile(page);
	await chooseBackup(page);
	expect(await answersInBackup(page)).toBe(2);
	const deleted = (await backupFile(page))!;
	await (await openSettings(page, 'Data')).getByRole('button', { name: 'Delete…' }).click();
	const confirm = page.getByRole('dialog', { name: /^Delete (this profile|“.+”)\?$/ });
	await expect(confirm).toContainText('Its backup file stays');
	await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
	await closeSettings(page);
	await expect(noProfile(page)).toBeVisible();
	// not even after a while, or after a restart
	await page.waitForTimeout(3500);
	await page.reload();
	await waitForApp(page, { profile: false });
	await expect(noProfile(page)).toBeVisible();
	await page.waitForTimeout(3500);
	expect(await answersIn(page, deleted)).toBe(2);
	// a new profile's next change is backed up as usual, to its own file: a new round, the only one there
	await waitForApp(page);
	await startRound(page, 'The keyboard');
	const rounds = async () => {
		const path = await backupFile(page);
		return path === null || path === deleted ? null : (JSON.parse((await fakeState(page)).disk[path]!) as { rounds: unknown[] }).rounds.length;
	};
	await expect.poll(rounds, { timeout: 8000 }).toBe(1);
	expect(await answersIn(page, deleted)).toBe(2);
});

test('songs as MIDI files: exported where the user chooses (.mid added), imported from a chosen file', async ({ page }) => {
	await installFakeTauri(page);
	await page.goto('/#/songs');
	await waitForApp(page);
	await page.getByRole('button', { name: 'Add an example song' }).click();
	await page.getByRole('button', { name: 'Edit', exact: true }).click();
	await onFake(page, 'fake.dialogPath = arg', '/home/user/Music/ode');
	await page.getByRole('button', { name: 'More', exact: true }).click();
	await page.getByRole('menuitem', { name: 'Export as MIDI file' }).click();
	await expect(page.getByText('Exported.')).toBeVisible();
	const written = (await fakeState(page)).bytes['/home/user/Music/ode.mid']!;
	expect(String.fromCharCode(...written.slice(0, 4))).toBe('MThd');

	await page.getByRole('button', { name: 'Back to the songs' }).click();
	await onFake(page, 'fake.dialogPath = arg', '/home/user/Music/ode.mid');
	await page.getByRole('button', { name: 'Import MIDI…' }).click();
	await expect(page).toHaveURL(/#\/song\/\d+$/);
	await expect(page.getByText('Imported “Ode to Joy (example)”.')).toBeVisible();
	await page.getByRole('button', { name: 'Back to the songs' }).click();
	await expect(page.getByRole('button', { name: /^Play along with Ode to Joy/ })).toHaveCount(2);
});

// Keel's settings (Keel 94ed49f): the Updates choice and the backup file live in keel-settings.json,
// which Keel's desktop app changes while Clavile is closed. Clavile's own settings stay their mirror.

const SETTINGS_KEY = 'clavile-settings-v1';

/** A restart with these stored settings (as an older version left them) and this keel-settings.json */
async function restartWith(page: Page, own: { updates: 'auto' | 'ask'; backupPath: string | null }, keelFile: string | null, keelSettings = true) {
	await page.evaluate(([key, own]) => localStorage.setItem(key, JSON.stringify(own)), [SETTINGS_KEY, own] as const);
	await onFake(page, 'Object.assign(fake, arg)', { keelFile, keelWrites: [], keelSettings, updater: true });
	await page.reload();
	await waitForApp(page);
}

/** The Updates choice shown in Settings → App */
async function shownUpdates(page: Page) {
	const settings = await openSettings(page, 'App');
	return { settings, choice: settings.getByRole('radiogroup', { name: 'Updates' }) };
}

const ownSettings = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!) as { updates: string; backupPath: string | null }, SETTINGS_KEY);

test('the first start with Keel’s settings writes keel-settings.json from the stored settings', async ({ page }) => {
	await restartWith(page, { updates: 'ask', backupPath: BACKUP }, null);
	await expect.poll(async () => (await fakeState(page)).keelWrites).toEqual([JSON.stringify({ updates: 'ask', backupPath: BACKUP })]);
	const { settings, choice } = await shownUpdates(page);
	await expect(choice.getByLabel('Manual', { exact: true })).toBeChecked();
	await showSection(settings, 'Data');
	await expect(settings).toContainText(SHOWN_BACKUP);
	// (and the next start reads it back, changing nothing)
	await closeSettings(page);
	await onFake(page, 'fake.keelWrites = []');
	await page.reload();
	await waitForApp(page);
	await expect((await shownUpdates(page)).choice.getByLabel('Manual', { exact: true })).toBeChecked();
	expect((await fakeState(page)).keelWrites).toEqual([]);
});

test('keel-settings.json changed while the app was closed wins over the stored settings', async ({ page }) => {
	await restartWith(page, { updates: 'auto', backupPath: BACKUP }, JSON.stringify({ updates: 'ask', backupPath: null, backupSetAt: 1 }));
	const { settings, choice } = await shownUpdates(page);
	await expect(choice.getByLabel('Manual', { exact: true })).toBeChecked();
	await showSection(settings, 'Data');
	await expect(settings.getByRole('button', { name: 'Choose…' })).toBeVisible();
	await expect(settings).not.toContainText(SHOWN_BACKUP);
	// the stored settings follow (the mirror a start reads first)
	expect(await ownSettings(page)).toMatchObject({ updates: 'ask', backupPath: null });
	// a change here goes to the file, keeping what Keel wrote there
	await showSection(settings, 'App');
	await choice.getByText('Automatic', { exact: true }).click();
	await expect.poll(async () => (await fakeState(page)).keelFile).toBe(JSON.stringify({ updates: 'auto', backupPath: null, backupSetAt: 1 }));
	expect(await ownSettings(page)).toMatchObject({ updates: 'auto' });
});

test('without Keel’s settings commands (an older Rust side) the stored settings still apply', async ({ page }) => {
	await restartWith(page, { updates: 'ask', backupPath: BACKUP }, null, false);
	const { settings, choice } = await shownUpdates(page);
	await expect(choice.getByLabel('Manual', { exact: true })).toBeChecked();
	await showSection(settings, 'Data');
	await expect(settings).toContainText(SHOWN_BACKUP);
	expect((await fakeState(page)).keelWrites).toEqual([]);
});
