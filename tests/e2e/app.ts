/** Helpers shared by the end-to-end tests. */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { makeProfile } from 'keel/test/playwright';
import { octaveOf, pianoKeyName } from '../../src/music/notes';
import type { Question } from '../../src/course/quiz';

/**
 * Picks `path` in the file chooser that `open` brings up (the app's hidden data file input, not the
 * MIDI one). Automated Firefox now and then never finishes a file picker and then ignores the page's
 * next `input.click()` (seen with a third import in one page; CashGuard's workaround, via Keel
 * 2026-12-16): there, once the app did click the input, the file is set on it directly. Anywhere
 * else a missing chooser fails.
 */
export async function chooseFile(page: Page, open: () => Promise<void>, path: string) {
	const input = page.locator('input[type=file][accept*=".json"]');
	await input.evaluate((el) => {
		el.dataset['clicked'] = '';
		el.addEventListener('click', () => (el.dataset['clicked'] = 'yes'), { once: true });
	});
	const firefox = test.info().project.name === 'firefox';
	const chooser = page.waitForEvent('filechooser', firefox ? { timeout: 10_000 } : {}).catch(() => null);
	await open();
	const opened = await chooser;
	if (opened) return opened.setFiles(path);
	expect(firefox, 'no file chooser opened').toBe(true);
	await expect(input, 'the app opened no file chooser').toHaveAttribute('data-clicked', 'yes');
	await input.setInputFiles(path);
}

/**
 * Waits until the data is loaded: only then do the file actions work. The pages (menu, round,
 * lessons) are only shown once it is; each has a button. A new install has no profile (Keel 3141f9a:
 * data is always in one) and asks for one: this makes it ("Mine"), unless `profile` is false (a
 * device that only receives, whose profile comes from the other device).
 */
export async function waitForApp(page: Page, { profile = true }: { profile?: boolean } = {}) {
	await expect(page.locator('main').getByRole('button').first()).toBeVisible();
	if (profile && (await noProfile(page).isVisible())) await makeProfile(page);
}

/** The prompt for a profile, shown instead of the app's pages while there's none */
export const noProfile = (page: Page) => page.getByRole('region', { name: 'New profile' });

/** Opens the settings */
export async function openSettings(page: Page, section?: SettingsSection) {
	await page.getByRole('button', { name: 'Settings', exact: true }).click();
	const dialog = page.getByRole('dialog', { name: 'Settings' });
	await expect(dialog).toBeVisible();
	if (section) await showSection(dialog, section);
	return dialog;
}

/** Settings' menu (Keel 97ccfd7): one button per section, each opens it as a pane */
export type SettingsSection = 'Appearance' | 'Days' | 'Piano' | 'Sync' | 'Data' | 'App';

/** Opens a section of the open Settings (from another section's pane too: back to the menu first) */
export async function showSection(dialog: Locator, section: SettingsSection) {
	const back = dialog.getByRole('button', { name: 'Settings', exact: true });
	if (await back.isVisible()) await back.click();
	await dialog.getByRole('button', { name: section, exact: true }).click();
	await expect(dialog.getByRole('heading', { name: section, exact: true })).toBeVisible();
}

/** Closes the settings with its × */
export async function closeSettings(page: Page) {
	const dialog = page.getByRole('dialog', { name: 'Settings' });
	await dialog.getByRole('button', { name: 'Close', exact: true }).click();
	await expect(dialog).toBeHidden();
}

/** The banner after an import (keel's UndoImportNotice): "Imported." with Undo import */
export const undoImportButton = (page: Page) => page.getByRole('button', { name: 'Undo import', exact: true });

/** Clicks one of the file actions, which are in the settings (the dialog closes) */
export async function fileAction(page: Page, name: 'Import' | 'Export') {
	const dialog = await openSettings(page, 'Data');
	await dialog.getByRole('button', { name, exact: true }).click();
}

// ------------------------------------------------------------------------------------ the topics

export type TopicName = 'The keyboard' | 'Reading notes' | 'Rhythm' | 'Scales' | 'Keys' | 'Intervals' | 'Chords' | 'Harmony' | 'Modes and more' | 'Ear training';

/** A topic's card in the menu (folded to its name until opened: see `openCard`) */
export const card = (page: Page, topic: TopicName | 'Mixed practice') => page.getByRole('region', { name: topic, exact: true });

/** Opens a menu card (it stays open, also across reloads, until another is opened) */
export async function openCard(page: Page, topic: TopicName | 'Mixed practice') {
	const fold = card(page, topic).locator('button.fold');
	if ((await fold.getAttribute('aria-expanded')) !== 'true') await fold.click();
	await expect(fold).toHaveAttribute('aria-expanded', 'true');
}

/** The card's "Continue · <n> points" button (there while a round is unfinished) */
export const continueButton = (page: Page, topic: TopicName) => card(page, topic).getByRole('button', { name: /^Continue · / });

/** A level wheel (in a menu card: a topic's, or mixed practice's) */
export const wheel = (region: Locator) => region.getByRole('group', { name: /practice level|Points for mixed practice/ });

const points = (n: number) => `${n} ${n === 1 ? 'point' : 'points'}`;

/** Turns a level wheel to `n` points by tapping that value */
export async function chooseLevel(region: Locator, n: number) {
	await wheel(region).getByRole('button', { name: points(n), exact: true }).click();
}

/** The current question's prompt (on a round or lesson page) */
export const prompt = (page: Page) => page.locator('.prompt');

/** Starts a new practice round from the menu (its wheel at `n` points, by default 1) and waits for its first question */
export async function startRound(page: Page, topic: TopicName, n = 1, tap = false) {
	await openCard(page, topic);
	await chooseLevel(card(page, topic), n);
	const button = page.getByRole('button', { name: `Practice ${topic}, ${points(n)}` });
	await (tap ? button.tap() : button.click());
	await expect(prompt(page)).toBeVisible();
}

/** The round shown (#/round/<id>): its questions and progress, from the app's data (dev hook) */
export async function shownRound(page: Page): Promise<{ questions: Question[]; progress: string }> {
	return page.evaluate(() => {
		const id = location.hash.split('/')[2];
		const w = window as unknown as { __clavileTest: { workspace: { data: { rounds: { id: string; questions: string; progress: string }[] } } } };
		const round = w.__clavileTest.workspace.data.rounds.find((g) => g.id === id)!;
		return { questions: JSON.parse(round.questions) as Question[], progress: round.progress };
	});
}

/** A piano key by its MIDI number, as the piano labels it ("C4", "C♯/D♭4") */
export const pianoKey = (page: Page, key: number) => page.getByRole('group', { name: 'Piano' }).getByRole('button', { name: `${pianoKeyName(key)}${octaveOf(key)}`, exact: true });

/**
 * How buttons are pressed: tapped/clicked, or with the keyboard (Enter on the focused button: also
 * works where a floating notice covers the bottom of the screen, e.g. an error that stays)
 */
export type Via = 'click' | 'keyboard';

const press = (button: Locator, via: Via) => (via === 'click' ? button.click() : button.press('Enter'));

/** Answers a question rightly in the UI (keys on the piano, a chord and Check, or the option) */
export async function answer(page: Page, question: Question, via: Via = 'click') {
	const a = question.answer;
	switch (a.type) {
		case 'key':
			await press(pianoKey(page, a.key), via);
			break;
		case 'keys':
			for (const k of a.keys) await press(pianoKey(page, k), via);
			break;
		case 'chord':
			for (const k of a.keys) await press(pianoKey(page, k), via);
			await press(page.getByRole('button', { name: 'Check', exact: true }), via);
			break;
		case 'choice':
			await press(page.locator('.options').getByRole('button', { name: a.options[a.correct]!, exact: true }), via);
			break;
	}
}

/** A key that is wrong for a one-key question (on the piano shown) */
export function wrongKey(question: Question): number {
	const a = question.answer;
	if (a.type !== 'key') throw new Error('not a one-key question');
	return a.key % 12 === 0 ? a.key + 2 : a.key - 1;
}

/**
 * Answers the round's current question rightly and goes on: right at the first try, the round goes
 * on by itself (waited for); after a mistake, with Next (Finish on the last)
 */
export async function answerCurrent(page: Page, via: Via = 'click') {
	const before = await shownRound(page);
	const question = before.questions[before.progress.length]!;
	await expect(prompt(page)).toHaveText(question.prompt);
	await answer(page, question, via);
	await expect.poll(async () => (await shownRound(page)).progress.length).toBe(before.progress.length + 1);
	if ((await shownRound(page)).progress.endsWith('-')) await press(page.getByRole('button', { name: /^(Next|Finish)$/ }), via);
	const next = before.progress.length + 2;
	if (next <= before.questions.length) await expect(page.getByText(`${next} / ${before.questions.length}`, { exact: true })).toBeVisible();
	else await expect(page.getByText(/right at the first try/)).toBeVisible();
}

/** Opens a topic's own settings with its gear button (on its menu card) */
export async function openTopicSettings(page: Page, topic: TopicName) {
	await openCard(page, topic);
	await page.getByRole('button', { name: `${topic} settings`, exact: true }).click();
	const dialog = page.getByRole('dialog', { name: `${topic} settings` });
	await expect(dialog).toBeVisible();
	return dialog;
}

/** Closes a dialog with its × */
export async function closeDialog(dialog: Locator) {
	await dialog.getByRole('button', { name: 'Close', exact: true }).click();
	await expect(dialog).toBeHidden();
}

/** Back from a round (or the lessons) to the menu */
export async function backToMenu(page: Page) {
	await page.getByRole('button', { name: 'Back to the menu' }).click();
	await expect(card(page, 'The keyboard')).toBeVisible();
}

/** Writes values straight into the app's storage (IndexedDB), by key */
export async function store(page: Page, values: Record<string, unknown>) {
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

/** The workspace's keys in IndexedDB (not phone sync's), with their values */
export async function stored(page: Page): Promise<Record<string, unknown>> {
	return page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve) => (indexedDB.open('keyval-store').onsuccess = (e) => resolve((e.target as IDBOpenDBRequest).result)));
		const s = db.transaction('keyval').objectStore('keyval');
		const read = <T,>(r: IDBRequest<T>) => new Promise<T>((resolve) => (r.onsuccess = () => resolve(r.result)));
		const [keys, values] = await Promise.all([read(s.getAllKeys()), read(s.getAll())]);
		return Object.fromEntries(keys.map((k, i) => [String(k), values[i] as unknown] as const).filter(([k]) => k.startsWith('clavile-') && !k.startsWith('clavile-sync')));
	});
}

