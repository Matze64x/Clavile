/** Songs: the example, playing along (speed, loop, options kept per song), the note editor. */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { closeDialog, waitForApp } from './app';

type SavedNote = [key: number, start: number, length: number, color: number];

/** The saved songs (through the dev-only test hook) */
async function songs(page: Page): Promise<{ title: string; tempo: number; notes: SavedNote[] }[]> {
	return page.evaluate(() => {
		const data = (window as unknown as { __clavileTest: { workspace: { data: { songs: { title: string; tempo: number; notes: { key: number; start: number; length: number; color: number }[] }[] } } } }).__clavileTest.workspace.data;
		return data.songs.map((s) => ({ title: s.title, tempo: s.tempo, notes: s.notes.map((n) => [n.key, n.start, n.length, n.color] as SavedNote) }));
	});
}

async function openSongs(page: Page) {
	await page.goto('/');
	await waitForApp(page);
	await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Songs' }).click();
	await expect(page).toHaveURL(/#\/songs$/);
}

test('the example song plays along: count-in, position, speed and loop, kept for next time', async ({ page }) => {
	await openSongs(page);
	await page.getByRole('button', { name: 'Add an example song' }).click();
	await expect(page).toHaveURL(/#\/song\/\d+$/);
	await expect(page.getByRole('heading', { name: 'Ode to Joy (example)' })).toBeVisible();
	const position = page.getByLabel('Measure and beat');
	await expect(position).toHaveText('1.1');

	await page.getByRole('button', { name: 'Slower' }).click();
	await page.getByRole('button', { name: 'Slower' }).click();
	await expect(page.getByRole('button', { name: /90 %/ })).toContainText('♩ = 90');
	await page.getByRole('button', { name: 'Play', exact: true }).click();
	await expect(position).toHaveText('Count-in');
	// (a measure of count-in at 90: under 3 s, then the song runs)
	await expect(position).toHaveText(/^1\.[2-4]$|^2\.\d$/, { timeout: 8000 });
	await page.getByRole('button', { name: 'Pause' }).click();
	const paused = await position.textContent();
	await page.waitForTimeout(400);
	await expect(position).toHaveText(paused!);

	await page.getByRole('button', { name: 'Loop', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Loop', exact: true })).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByRole('button', { name: 'Loop start: measure 1' })).toBeVisible();
	await page.getByRole('button', { name: 'Options' }).click();
	const options = page.getByRole('dialog', { name: 'Playing along' });
	await options.getByRole('button', { name: 'Loop starts a measure later' }).click();
	await options.getByRole('switch', { name: 'The app plays Blue' }).uncheck();
	await options.getByRole('button', { name: 'Done' }).click();
	await expect(page.getByRole('button', { name: 'Loop start: measure 2' })).toBeVisible();

	// kept on this device: speed, loop and colors are back after a reload
	await page.reload();
	await expect(page.getByRole('button', { name: /90 %/ })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Loop start: measure 2' })).toBeVisible();
	await page.getByRole('button', { name: 'Options' }).click();
	await expect(page.getByRole('dialog', { name: 'Playing along' }).getByRole('switch', { name: 'The app plays Blue' })).not.toBeChecked();
});

test('notes entered from the piano are saved; undo, title, deleting the song with undo', async ({ page }) => {
	await openSongs(page);
	await page.getByRole('button', { name: 'New song' }).click();
	await expect(page).toHaveURL(/#\/song\/\d+\/edit$/);
	const piano = page.getByRole('group', { name: 'Piano' });
	for (const key of ['C4', 'E4', 'G4']) await piano.getByRole('button', { name: key, exact: true }).click();
	await page.getByRole('button', { name: 'Eighth note' }).click();
	await page.getByRole('button', { name: 'Blue', exact: true }).click();
	await piano.getByRole('button', { name: 'C5', exact: true }).click();
	await expect.poll(async () => (await songs(page))[0]?.notes).toEqual([
		[60, 0, 24, 0],
		[64, 24, 24, 0],
		[67, 48, 24, 0],
		[72, 72, 12, 1],
	]);
	// Backspace takes back the note just entered
	await page.keyboard.press('Backspace');
	await expect.poll(async () => (await songs(page))[0]?.notes.length).toBe(3);
	await piano.getByRole('button', { name: 'C5', exact: true }).click();
	await expect.poll(async () => (await songs(page))[0]?.notes.at(-1)).toEqual([72, 72, 12, 1]);
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect.poll(async () => (await songs(page))[0]?.notes.length).toBe(3);
	await page.getByRole('button', { name: 'Redo' }).click();
	await expect.poll(async () => (await songs(page))[0]?.notes.length).toBe(4);
	await page.getByLabel('Title').fill('Arpeggio');
	await page.getByLabel('Title').press('Enter');
	await page.getByLabel('Tempo (quarter notes per minute)').fill('72');
	await page.getByLabel('Tempo (quarter notes per minute)').press('Enter');
	await expect.poll(async () => (await songs(page))[0]).toMatchObject({ title: 'Arpeggio', tempo: 72 });
	// a change still waiting to be saved is saved at once when the app needs everything saved
	// (an update's reload, the desktop window closing): no wait for the pause after typing
	await piano.getByRole('button', { name: 'C5', exact: true }).click();
	await page.evaluate(() => (window as unknown as { __clavileTest: { workspace: { settled(): Promise<void> } } }).__clavileTest.workspace.settled());
	expect((await songs(page))[0]?.notes).toHaveLength(5);
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect.poll(async () => (await songs(page))[0]?.notes.length).toBe(4);

	await page.getByRole('button', { name: 'Back to the songs' }).click();
	await expect(page.getByRole('button', { name: 'Play along with Arpeggio' })).toContainText('4/4 · ♩ = 72 · 1 measure · 4 notes');
	await page.getByRole('button', { name: 'Edit Arpeggio' }).click();
	await page.getByRole('button', { name: 'More', exact: true }).click();
	// deleted at once (as in every app), the notice offers Undo
	await page.getByRole('menuitem', { name: 'Delete this song' }).click();
	await expect(page).toHaveURL(/#\/songs$/);
	await expect(page.getByText('Deleted “Arpeggio”.')).toBeVisible();
	await expect.poll(async () => (await songs(page)).length).toBe(0);
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Play along with Arpeggio' })).toBeVisible();
});

test('drawing, moving, stretching and deleting notes with the mouse', async ({ page, isMobile }) => {
	test.skip(isMobile, 'the editor is made for a mouse');
	await openSongs(page);
	await page.getByRole('button', { name: 'New song' }).click();
	const grid = page.locator('svg.grid');
	await expect(grid).toBeVisible();
	// the grid: a row of 16 px per key (C8 on top), a quarter note 64 px wide at the start
	const at = async (key: number, quarter: number) => {
		const box = (await grid.boundingBox())!;
		return { x: box.x + quarter * 64 + 4, y: box.y + (108 - key) * 16 + 8 };
	};
	const click = async (key: number, quarter: number, options?: { button: 'right' }) => {
		const p = await at(key, quarter);
		await page.mouse.click(p.x, p.y, options);
	};
	const drag = async (from: { x: number; y: number }, dx: number, dy: number) => {
		await page.mouse.move(from.x, from.y);
		await page.mouse.down();
		await page.mouse.move(from.x + dx, from.y + dy, { steps: 5 });
		await page.mouse.up();
	};
	// (the view opens around D4: these keys are shown)
	await click(62, 0);
	await click(64, 1);
	await expect.poll(async () => (await songs(page))[0]?.notes).toEqual([
		[62, 0, 24, 0],
		[64, 24, 24, 0],
	]);
	// the second note a quarter later and two keys up
	await drag(await at(64, 1.2), 64, -32);
	await expect.poll(async () => (await songs(page))[0]?.notes).toEqual([
		[62, 0, 24, 0],
		[66, 48, 24, 0],
	]);
	// its right end: twice as long
	const end = await at(66, 2);
	await drag({ x: end.x + 64 - 7, y: end.y }, 64, 0);
	await expect.poll(async () => (await songs(page))[0]?.notes).toEqual([
		[62, 0, 24, 0],
		[66, 48, 48, 0],
	]);
	await click(62, 0.5, { button: 'right' });
	await expect.poll(async () => (await songs(page))[0]?.notes).toEqual([[66, 48, 48, 0]]);
	await page.keyboard.press('Control+z');
	await expect.poll(async () => (await songs(page))[0]?.notes.length).toBe(2);
	// select all, an octave down, delete
	await page.keyboard.press('Control+a');
	await page.keyboard.press('Shift+ArrowDown');
	await expect.poll(async () => (await songs(page))[0]?.notes).toEqual([
		[50, 0, 24, 0],
		[54, 48, 48, 0],
	]);
	await page.keyboard.press('Delete');
	await expect.poll(async () => (await songs(page))[0]?.notes).toEqual([]);
});

test('the editor hides a color (as the play screen, same settings): its notes can’t be selected; choosing it shows it again', async ({ page, isMobile }) => {
	test.skip(isMobile, 'the editor is made for a mouse');
	await openSongs(page);
	await page.getByRole('button', { name: 'New song' }).click();
	const piano = page.getByRole('group', { name: 'Piano' });
	const notes = page.locator('svg.grid rect.note');
	// a gold and a blue D4 at the same place: one covers the other
	await page.getByRole('button', { name: 'Chord' }).click();
	await piano.getByRole('button', { name: 'D4', exact: true }).click();
	await page.getByRole('button', { name: 'Blue', exact: true }).click();
	await piano.getByRole('button', { name: 'D4', exact: true }).click();
	await expect(notes).toHaveCount(2);

	await page.getByRole('button', { name: 'Colors shown and played' }).click();
	const colors = page.getByRole('dialog', { name: 'Colors' });
	await colors.getByRole('switch', { name: 'Blue shown' }).click();
	await colors.getByRole('switch', { name: 'The app plays Gold' }).click();
	await closeDialog(colors);
	await expect(notes).toHaveCount(1);
	await expect(page.getByRole('button', { name: 'Blue (hidden)' })).toBeVisible();
	// select all takes only what's shown
	await page.keyboard.press('Control+a');
	await page.keyboard.press('Delete');
	await expect.poll(async () => (await songs(page))[0]?.notes).toEqual([[62, 0, 24, 1]]);
	await expect(notes).toHaveCount(0);

	// the play screen has the same settings
	await page.getByRole('button', { name: 'Play along' }).click();
	await page.getByRole('button', { name: 'Options' }).click();
	const options = page.getByRole('dialog', { name: 'Playing along' });
	await expect(options.getByRole('switch', { name: 'Blue shown' })).not.toBeChecked();
	await options.getByRole('button', { name: 'Done' }).click();
	await page.getByRole('button', { name: 'Edit', exact: true }).click();
	await expect(notes).toHaveCount(0);
	// choosing the color for new notes shows it again
	await page.getByRole('button', { name: 'Blue (hidden)' }).click();
	await expect(notes).toHaveCount(1);
	await page.getByRole('button', { name: 'Colors shown and played' }).click();
	await expect(colors.getByRole('switch', { name: 'Blue shown' })).toBeChecked();
});

test('a song exported as a MIDI file comes back from it as it was; a file that isn’t one is refused', async ({ page }, testInfo) => {
	test.skip(testInfo.project.use.hasTouch === true, 'touch screens share the file instead of downloading it');
	await openSongs(page);
	await page.getByRole('button', { name: 'Add an example song' }).click();
	await page.getByRole('button', { name: 'Edit', exact: true }).click();
	await expect(page).toHaveURL(/#\/song\/\d+\/edit$/);
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'More', exact: true }).click();
	await page.getByRole('menuitem', { name: 'Export as MIDI file' }).click();
	const file = await download;
	expect(file.suggestedFilename()).toBe('Ode to Joy (example).mid');
	const exported = testInfo.outputPath('ode.mid');
	await file.saveAs(exported);
	expect(readFileSync(exported).subarray(0, 4).toString('latin1')).toBe('MThd');

	await page.getByRole('button', { name: 'Back to the songs' }).click();
	const chooser = page.waitForEvent('filechooser');
	await page.getByRole('button', { name: 'Import MIDI…' }).click();
	await (await chooser).setFiles(exported);
	await expect(page).toHaveURL(/#\/song\/\d+$/);
	await expect(page.getByRole('heading', { name: 'Ode to Joy (example)' })).toBeVisible();
	await expect(page.getByText('Imported “Ode to Joy (example)”.')).toBeVisible();
	const [first, second] = await songs(page);
	expect(second).toEqual(first);

	await page.goto('/#/songs');
	const refused = page.waitForEvent('filechooser');
	await page.getByRole('button', { name: 'Import MIDI…' }).click();
	await (await refused).setFiles({ name: 'notes.mid', mimeType: 'audio/midi', buffer: Buffer.from('{"version": 2}') });
	await expect(page.getByText('This isn’t a MIDI file.')).toBeVisible();
	expect(await songs(page)).toHaveLength(2);
});

test('a tab opens fresh: tapping the open tab goes back to its start, and tabs start there', async ({ page }) => {
	await openSongs(page);
	const tabs = page.getByRole('navigation', { name: 'Sections' });
	await page.getByRole('button', { name: 'Add an example song' }).click();
	await expect(page).toHaveURL(/#\/song\/\d+$/);
	// the open tab, tapped from a song: back to the songs
	await tabs.getByRole('button', { name: 'Songs' }).click();
	await expect(page).toHaveURL(/#\/songs$/);
	await page.getByRole('button', { name: /^Play along with/ }).click();
	// switching: Learn starts at the menu, Songs at the list (not the song left open)
	await tabs.getByRole('button', { name: 'Learn' }).click();
	await expect(page).not.toHaveURL(/#/);
	await tabs.getByRole('button', { name: 'Songs' }).click();
	await expect(page).toHaveURL(/#\/songs$/);
});
