/**
 * Syncing two devices with the app's real storage: two browser contexts (each its own IndexedDB,
 * like two devices) whose sync managers are connected through the test runner instead of the
 * network. Uses the dev-only `__clavileTest` hook (see `App.svelte`).
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { makeProfile } from 'keel/test/playwright';
import { answerCurrent, backToMenu, closeSettings, continueButton, closeDialog, fileAction, noProfile, openCard, openSettings, openTopicSettings, startRound, store, stored, waitForApp } from './app';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

// (keel/sync is TypeScript in node_modules: Node loads it only through Vite)
const { hashText } = (await runnerImport<typeof import('keel/sync/core')>('keel/sync/core')).module;

const FIXTURE = fileURLToPath(new URL('../fixtures/example.json', import.meta.url));

interface Device {
	page: Page;
	id: string;
	kind: 'pc' | 'phone';
}

async function openDevice(context: BrowserContext, id: string, kind: 'pc' | 'phone'): Promise<Device> {
	const page = await context.newPage();
	await page.goto('/');
	// (a new install has no profile: a test makes one, named after the device, where it enters data)
	await waitForApp(page, { profile: false });
	await expect(noProfile(page)).toBeVisible();
	return { page, id, kind };
}

/** Bridges already set up (they survive reloads) */
const bridged = new WeakSet<Page>();

/** Connects two devices' sync managers; messages go through the test runner (in order). */
async function connect(a: Device, b: Device) {
	const links: [Device, Device][] = [
		[a, b],
		[b, a],
	];
	for (const [from, to] of links) {
		if (bridged.has(from.page)) continue;
		bridged.add(from.page);
		await from.page.exposeBinding(`__sendTo_${to.id}`, async (_source, text: string) => {
			await to.page.evaluate(([peer, text]) => (window as never as { __receive: Record<string, (t: string) => void> }).__receive[peer]!(text), [from.id, text] as const);
		});
	}
	// a mailbox per connection first: messages arriving before the session is attached wait there
	for (const [self, peer] of links) {
		await self.page.evaluate((peer) => {
			const w = window as never as { __receive?: Record<string, (t: string) => void>; __inbox?: Record<string, string[]> };
			const inbox: string[] = ((w.__inbox ??= {})[peer] = []);
			(w.__receive ??= {})[peer] = (text) => void inbox.push(text);
		}, peer.id);
	}
	for (const [self, peer] of links) {
		await self.page.evaluate(
			({ self, peer }) => {
				const w = window as never as {
					__clavileTest: { workspace: unknown; format: unknown; names: unknown; SyncManager: new (...args: unknown[]) => { attach(c: unknown, phone: boolean): { receive(t: string): void; closed(): void } }; notices: { info(t: string): void } };
					__receive?: Record<string, (t: string) => void>;
					__inbox?: Record<string, string[]>;
					__managers?: unknown[];
				} & Record<string, (t: string) => Promise<void>>;
				const { workspace, format, names, SyncManager, notices } = w.__clavileTest;
				const report = (r: { peer: { name: string } }) => notices.info(`Synced with ${r.peer.name}.`);
				const manager = new SyncManager({ workspace, format, names, report }, () => ({ id: self.id, name: self.id, kind: self.kind }));
				// messages are passed on one after the other, in order
				let chain = Promise.resolve();
				const connection = {
					peerId: peer.id,
					send: (text: string) => void (chain = chain.then(() => w[`__sendTo_${peer.id}`]!(text))),
					close: () => undefined,
				};
				(w.__managers ??= []).push(manager);
				const handlers = manager.attach(connection, peer.kind === 'phone');
				(w.__receive ??= {})[peer.id] = handlers.receive;
				for (const text of w.__inbox![peer.id]!.splice(0)) handlers.receive(text);
			},
			{ self: { id: self.id, kind: self.kind }, peer: { id: peer.id, kind: peer.kind } },
		);
	}
}

async function importFixture(page: Page) {
	const chooser = page.waitForEvent('filechooser');
	await fileAction(page, 'Import');
	await (await chooser).setFiles(FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await openCard(page, 'Scales');
	await expect(continueButton(page, 'Scales')).toBeVisible();
}

/**
 * The device's rounds, as "kind/level/open|done", sorted (the data's order is by start second, then
 * by random id: two rounds started within the same second come in either order)
 */
const rounds = async (page: Page) =>
	(
		await page.evaluate(() =>
			(window as never as { __clavileTest: { workspace: { data: { rounds: { kind: string; level: string; finished: number | null }[] } } } }).__clavileTest.workspace.data.rounds.map(
				(g) => `${g.kind}/${g.level}/${g.finished === null ? 'open' : 'done'}`,
			),
		)
	).sort();

interface Dataset {
	id: string;
	name: string;
	renamedAt: number;
}

/** The device's profiles by name, the shown one marked */
const profileNames = (page: Page) =>
	page.evaluate(() =>
		(window as never as { __clavileTest: { workspace: { profiles: { dataset: Dataset | null; current: boolean }[] } } }).__clavileTest.workspace.profiles.map(
			(p) => `${p.dataset?.name ?? '?'}${p.current ? ' (shown)' : ''}`,
		),
	);

/** The device's data set: in the workspace, and as stored with the shown profile's head (the first profile's key has no `@<pid>`) */
async function dataset(page: Page): Promise<Dataset | null> {
	const { shown, pid } = await page.evaluate(() => {
		const { workspace } = (window as never as { __clavileTest: { workspace: { dataset: Dataset | null; profiles: { pid: string; current: boolean }[] } } }).__clavileTest;
		return { shown: workspace.dataset, pid: workspace.profiles.find((p) => p.current)!.pid };
	});
	const head = (await stored(page))[pid ? `clavile-workspace-v1@${pid}` : 'clavile-workspace-v1'] as { dataset?: Dataset };
	expect(head.dataset ?? null).toEqual(shown);
	return shown;
}

test('two devices sync new rounds, answers, topic settings and replaced rounds both ways, and keep their base across restarts', async ({ browser }) => {
	const pcContext = await browser.newContext();
	const phoneContext = await browser.newContext();
	const pc = await openDevice(pcContext, 'pc-1', 'pc');
	const phone = await openDevice(phoneContext, 'phone-1', 'phone');

	await makeProfile(pc.page, 'pc-1');
	await makeProfile(phone.page, 'phone-1');
	await importFixture(pc.page);
	await startRound(phone.page, 'The keyboard');
	await connect(pc, phone);

	// both have data and never synced: their data sets aren't related, so each gets the other's as a
	// profile of its own (Keel 2bdd3e9), the shown data stays as it was
	await expect.poll(() => profileNames(pc.page)).toEqual(['pc-1 (shown)', 'phone-1']);
	await expect.poll(() => profileNames(phone.page)).toEqual(['phone-1 (shown)', 'pc-1']);
	expect(await rounds(pc.page)).toEqual(['keyboard/1/done', 'scales/2/open']);
	expect(await rounds(phone.page)).toEqual(['keyboard/1/open']);

	// the user merges the phone's profile into the PC's (Settings → Data, on either device; here the
	// phone): it's deleted on both, its data added to the other
	const settings = await openSettings(phone.page, 'Data');
	await settings.getByRole('button', { name: 'Merge phone-1 into…' }).click();
	await phone.page.getByRole('dialog', { name: 'Merge “phone-1” into…' }).getByRole('button', { name: 'pc-1', exact: true }).click();
	await closeSettings(phone.page);

	// merged: both sides show everything, in one data set
	const combined = ['keyboard/1/done', 'scales/2/open', 'keyboard/1/open'].sort();
	await expect.poll(() => rounds(pc.page)).toEqual(combined);
	await expect.poll(() => rounds(phone.page)).toEqual(combined);
	// (no "Synced with" check here: the phone merged locally, so the sync may change nothing on it,
	// and Keel reports only a sync that did; desktop-sync.spec checks the report)
	await expect.poll(() => dataset(phone.page)).toEqual(await dataset(pc.page));
	await expect.poll(() => profileNames(pc.page)).toEqual(['pc-1 (shown)']);
	await expect.poll(() => profileNames(phone.page)).toEqual(['pc-1 (shown)']);

	// an answer on the phone reaches the PC; then the PC watches while the phone practices
	await answerCurrent(phone.page);
	await openCard(pc.page, 'The keyboard');
	await continueButton(pc.page, 'The keyboard').click();
	await expect(pc.page.getByText('2 / 10')).toBeVisible();
	await answerCurrent(phone.page);
	await expect(pc.page.getByText('3 / 10')).toBeVisible();
	await backToMenu(pc.page);
	await backToMenu(phone.page);

	// a topic's settings are shared: changed on the phone, the PC has them too
	const phoneSettings = await openTopicSettings(phone.page, 'Scales');
	await phoneSettings.getByRole('radiogroup', { name: 'After a wrong answer' }).getByText('Show the answer', { exact: true }).click();
	await closeDialog(phoneSettings);
	const pcSettings = await openTopicSettings(pc.page, 'Scales');
	await expect(pcSettings.getByRole('radiogroup', { name: 'After a wrong answer' }).getByLabel('Show the answer', { exact: true })).toBeChecked();
	await expect(pcSettings.getByRole('radiogroup', { name: 'Key names on the piano' }).getByLabel('C only', { exact: true })).toBeChecked();
	await closeDialog(pcSettings);
	// (the other topic's stay as they were)
	const keyboardSettings = await openTopicSettings(pc.page, 'The keyboard');
	await expect(keyboardSettings.getByRole('radiogroup', { name: 'Key names on the piano' }).getByLabel('All', { exact: true })).toBeChecked();
	await closeDialog(keyboardSettings);

	// a new round on the PC replaces its unfinished one of that topic, on the phone too
	await startRound(pc.page, 'Scales', 1);
	await backToMenu(pc.page);
	await openCard(phone.page, 'Scales');
	await expect(continueButton(phone.page, 'Scales')).toHaveText('Continue · 1 point');
	await expect.poll(() => rounds(phone.page)).toEqual(['keyboard/1/done', 'keyboard/1/open', 'scales/1/open'].sort());

	// after a restart (offline meanwhile), a replaced round on the phone still carries over: the base
	// was stored; and an answer on the PC meanwhile arrives
	// (not waiting for "load": on a busy machine the dev server held it up past the timeout; the app's own ready state counts)
	await phone.page.reload({ waitUntil: 'domcontentloaded' });
	await pc.page.reload({ waitUntil: 'domcontentloaded' });
	await waitForApp(phone.page);
	await waitForApp(pc.page);
	await startRound(phone.page, 'The keyboard', 3);
	await backToMenu(phone.page);
	await openCard(pc.page, 'Scales');
	await continueButton(pc.page, 'Scales').click();
	await answerCurrent(pc.page);
	await backToMenu(pc.page);
	await connect(pc, phone);
	const after = ['keyboard/1/done', 'scales/1/open', 'keyboard/3/open'].sort();
	await expect.poll(() => rounds(pc.page)).toEqual(after);
	await expect.poll(() => rounds(phone.page)).toEqual(after);
	await openCard(pc.page, 'The keyboard');
	await expect(continueButton(pc.page, 'The keyboard')).toHaveText('Continue · 3 points');
	await openCard(phone.page, 'Scales');
	await continueButton(phone.page, 'Scales').click();
	await expect(phone.page.getByText('2 / 10')).toBeVisible();

	await pcContext.close();
	await phoneContext.close();
});

test('deleting the only profile on one device deletes it on the other at the next sync; then both ask for a new one', async ({ browser }) => {
	const pcContext = await browser.newContext();
	const phoneContext = await browser.newContext();
	const pc = await openDevice(pcContext, 'pc-1', 'pc');
	const phone = await openDevice(phoneContext, 'phone-1', 'phone');
	await makeProfile(pc.page, 'pc-1');
	await importFixture(pc.page);
	// (the phone has none: it gets the PC's, and shows it)
	await connect(pc, phone);
	await expect.poll(() => profileNames(phone.page)).toEqual(['pc-1 (shown)']);
	await openCard(phone.page, 'Scales');
	await expect(continueButton(phone.page, 'Scales')).toBeVisible();
	const all = await rounds(pc.page);

	// apart (restarted), the phone deletes its profile
	await phone.page.reload({ waitUntil: 'domcontentloaded' });
	await pc.page.reload({ waitUntil: 'domcontentloaded' });
	await waitForApp(phone.page, { profile: false });
	await waitForApp(pc.page, { profile: false });
	await openCard(phone.page, 'Scales');
	await expect(continueButton(phone.page, 'Scales')).toBeVisible();
	const settings = await openSettings(phone.page, 'Data');
	await settings.getByRole('button', { name: 'Delete…' }).click();
	await phone.page.getByRole('dialog', { name: /^Delete (this profile|“.+”)\?$/ }).getByRole('button', { name: 'Delete', exact: true }).click();
	await closeSettings(phone.page);
	await expect(noProfile(phone.page)).toBeVisible();
	expect(all.length).toBeGreaterThan(0);

	await connect(pc, phone);
	await expect(noProfile(pc.page)).toBeVisible();
	expect(await profileNames(pc.page)).toEqual([]);
	expect(await profileNames(phone.page)).toEqual([]);

	await pcContext.close();
	await phoneContext.close();
});

// Devices that synced before data sets existed (2026-12): their stored data has none, and they
// keep syncing without asking; after the first sync both have the same data set.
test('two devices that synced on a version without data sets keep syncing without asking', async ({ browser }) => {
	const text = readFileSync(FIXTURE, 'utf8');
	const lines = text.split('\n').filter((l) => l.startsWith('\t\t{"id"')).map((l) => l.replace(/,$/, ''));
	const withoutRounds = text.replace(/\n\t"rounds": \[\n[\s\S]*?\n\t\],\n/, '\n\t"rounds": [],\n');
	const roundKeys = Object.fromEntries(lines.map((l) => [`clavile-round-v1:${JSON.parse(l).id}`, l]));
	const base = { text, hash: hashText(text), previous: null };
	const contexts = [await browser.newContext(), await browser.newContext()];
	const pc = await openDevice(contexts[0]!, 'pc-1', 'pc');
	const phone = await openDevice(contexts[1]!, 'phone-1', 'phone');
	// as the older version stored it: the same data on both, each with a base for the other
	for (const [device, peer] of [
		[pc, phone],
		[phone, pc],
	] as const) {
		await store(device.page, { 'clavile-workspace-v1': { withoutRounds, fileName: null, revision: 5 }, ...roundKeys, [`clavile-base-v1:${peer.id}`]: base });
		await device.page.reload({ waitUntil: 'domcontentloaded' });
		await waitForApp(device.page);
		expect(await dataset(device.page)).toBe(null);
	}
	const before = await rounds(pc.page);
	expect(before).toEqual(['keyboard/1/done', 'scales/2/open']);

	// a new round on the phone reaches the PC, without a question
	await startRound(phone.page, 'The keyboard');
	await connect(pc, phone);
	const after = [...before, 'keyboard/1/open'].sort();
	await expect.poll(() => rounds(pc.page)).toEqual(after);
	expect(await profileNames(pc.page)).toHaveLength(1);
	expect(await profileNames(phone.page)).toHaveLength(1);
	await expect.poll(() => dataset(phone.page)).not.toBe(null);
	await expect.poll(() => dataset(pc.page)).toEqual(await dataset(phone.page));

	for (const context of contexts) await context.close();
});
