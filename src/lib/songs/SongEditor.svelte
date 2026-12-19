<!--
	The note editor (made for a computer; works on a tablet too): the song's title, tempo and time
	signature, the piano roll (`PianoRoll.svelte`), and below it a piano to enter notes at the cursor,
	one after another (or as a chord). The tools: the grid, the length and color of new notes (applied
	to the selected ones too), undo and redo, playing from the cursor, zoom, and which colors are shown
	and played (the play screen's settings: hidden notes can't be selected, and a color comes back
	when chosen or when notes are added in it).

	Every change is saved by itself (half a second after the last), so there's nothing to save; undo
	and redo are the editor's own, for as long as it's open.
-->
<script lang="ts">
	import { onDestroy, onMount, untrack } from 'svelte';
	import { attempt, errorMessage, Modal, notices, PageBar, shortcuts, touchFirst } from 'keel/ui';
	import { deleteSong, updateSong, type Song } from '../../core';
	import NoteIcon from './NoteIcon.svelte';
	import { GRIDS, keyRange, LENGTHS, maxTick, measureCount, measureTicks, MAX_TEMPO, MAX_TITLE, MIN_TEMPO, PPQ } from '../../songs/song';
	import { moveNotes, noteId, placeCopies, setColor, setLength, snap, withIds, withoutIds, type RollNote } from '../../songs/roll';
	import type { SongNote } from '../../songs/song';
	import type { TimeSignature } from '../../music/rhythm';
	import { piano } from '../audio';
	import Piano from '../piano/Piano.svelte';
	import PlayIcon from '../ui/PlayIcon.svelte';
	import PianoRoll from './PianoRoll.svelte';
	import ColorChoices from './ColorChoices.svelte';
	import { NOTE_COLORS } from './colors';
	import { SongPlayer } from './player.svelte';
	import { loadPrefs, savePrefs } from './play-prefs';
	import { songTitle } from './display';
	import { exportMidi } from './midi-files';
	import type { Workspace } from '../workspace.svelte';

	let { workspace, song, onexit, onplay }: { workspace: Workspace; song: Song; onexit: () => void; onplay: () => void } = $props();

	interface Draft {
		readonly title: string;
		readonly tempo: number;
		readonly meter: TimeSignature;
		readonly notes: readonly RollNote[];
	}

	const id = untrack(() => song.id);
	let draft = $state.raw<Draft>(untrack(() => ({ title: song.title, tempo: song.tempo, meter: song.meter, notes: withIds(song.notes) })));
	let selected = $state.raw<ReadonlySet<number>>(new Set());
	let cursor = $state(0);
	let grid = $state<number>(PPQ / 4);
	let length = $state<number>(PPQ);
	let dotted = $state(false);
	let color = $state(0);
	let chord = $state(false);
	let pxPerTick = $state(64 / PPQ);
	/** The ⋯ menu is open */
	let menuOpen = $state(false);
	let colorsOpen = $state(false);
	/** Colors not shown (shared with the play screen, like the colors the app doesn't play) */
	let hidden = $state.raw<ReadonlySet<number>>(new Set(loadPrefs(id).hidden));

	/** The menu closes on a click outside it or Escape */
	function closeOutside(menu: HTMLElement) {
		const onDown = (e: PointerEvent) => {
			if (!menu.parentElement!.contains(e.target as Node)) menuOpen = false;
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key !== 'Escape') return;
			e.preventDefault();
			e.stopPropagation();
			menuOpen = false;
		};
		document.addEventListener('pointerdown', onDown, true);
		document.addEventListener('keydown', onKey, true);
		(menu.querySelector('button') as HTMLElement | null)?.focus();
		return () => {
			document.removeEventListener('pointerdown', onDown, true);
			document.removeEventListener('keydown', onKey, true);
		};
	}

	/** Hands the song as it's shown (also what isn't saved yet) to the user as a MIDI file */
	function exportFile() {
		menuOpen = false;
		// (no await before it: the browser allows the download or share sheet only right after the click)
		exportMidi({ title: draft.title.trim(), tempo: draft.tempo, meter: draft.meter, notes: withoutIds(draft.notes) }).then(
			(done) => done && notices.info('Exported.'),
			(e: unknown) => notices.error(`Can’t export the song: ${errorMessage(e)}`),
		);
	}

	/** The song is being deleted: nothing more to save */
	let deleting = false;
	let roll: PianoRoll;

	const newLength = $derived(dotted ? length * 1.5 : length);
	const measure = $derived(measureTicks(draft.meter));
	const measures = $derived(measureCount(draft.notes, draft.meter));
	const shownMeasures = $derived(Math.max(16, measures + 8));
	const limit = $derived(maxTick(draft.meter));

	// ------------------------------------------------------------------ undo, redo, saving

	let past: Draft[] = [];
	let future: Draft[] = [];
	let canUndo = $state(false);
	let canRedo = $state(false);
	/** The draft as it was before the current drag (undo goes back to it) */
	let before: Draft = untrack(() => draft);

	/** A finished change: one step to undo */
	function commit(next: Draft) {
		if (next === before) return;
		past.push(before);
		if (past.length > 300) past.shift();
		future = [];
		before = next;
		draft = next;
		[canUndo, canRedo] = [true, false];
		scheduleSave();
	}

	/** A change in progress (dragging): shown, not yet a step */
	function preview(next: Draft) {
		draft = next;
	}

	function undo() {
		const previous = past.pop();
		if (!previous) return;
		future.push(before);
		before = previous;
		draft = previous;
		selected = new Set([...selected].filter((sid) => previous.notes.some((n) => n.id === sid)));
		[canUndo, canRedo] = [past.length > 0, true];
		scheduleSave();
	}

	function redo() {
		const next = future.pop();
		if (!next) return;
		past.push(before);
		before = next;
		draft = next;
		[canUndo, canRedo] = [true, future.length > 0];
		scheduleSave();
	}

	let saveTimer: ReturnType<typeof setTimeout> | null = null;
	/** What was last written, to tell our saves from changes synced in */
	let saved = untrack(() => storedText(song));

	function storedText(s: Pick<Song, 'title' | 'tempo' | 'meter' | 'notes'>): string {
		return JSON.stringify([s.title.trim(), s.tempo, s.meter.top, s.meter.bottom, s.notes]);
	}

	function scheduleSave() {
		if (saveTimer) clearTimeout(saveTimer);
		saveTimer = setTimeout(() => void save(), 500);
	}

	/** Saves the draft now if it changed; resolves once saved (a failure shows as a notice) */
	async function save(): Promise<void> {
		if (saveTimer) clearTimeout(saveTimer);
		saveTimer = null;
		if (deleting) return;
		const fields = { title: draft.title, tempo: draft.tempo, meter: draft.meter, notes: withoutIds(draft.notes) };
		const text = storedText(fields);
		if (text === saved) return;
		saved = text;
		await attempt(notices.error.bind(notices), () => workspace.edit('Edit the song', (d, now) => (d.songs.some((s) => s.id === id) ? updateSong(d, id, fields, now) : d), { undoable: false }));
	}
	// an update's reload, the desktop window closing or its backup save what's still waiting first
	const releasePending = untrack(() => workspace.holdPending(save));

	onDestroy(() => {
		releasePending();
		void save();
		player.destroy();
	});

	// a change synced in from another device (not one of ours): shown, and undo starts over
	$effect(() => {
		const text = storedText(song);
		untrack(() => {
			if (text === saved || saveTimer) return;
			saved = text;
			const next = { title: song.title, tempo: song.tempo, meter: song.meter, notes: withIds(song.notes) };
			[draft, before, past, future, selected] = [next, next, [], [], new Set()];
			[canUndo, canRedo] = [false, false];
			notices.info('The song was changed on another device: this is the new version.');
		});
	});

	// ------------------------------------------------------------------ editing

	function setNotes(notes: readonly RollNote[], done: boolean) {
		(done ? commit : preview)({ ...draft, notes });
		// (a note drawn in a hidden color: that color is shown again)
		if (done) showColors(notes.filter((n) => selected.has(n.id)).map((n) => n.color));
	}

	/** Hides colors: their notes are no longer selected, and Backspace no longer takes back hidden notes */
	function setHidden(next: ReadonlySet<number>) {
		hidden = next;
		selected = new Set(draft.notes.filter((n) => selected.has(n.id) && !next.has(n.color)).map((n) => n.id));
		if (lastEntered && draft.notes.some((n) => lastEntered!.ids.has(n.id) && next.has(n.color))) lastEntered = null;
	}

	/** Shows these colors again if they're hidden (notes are added or colored in them) */
	function showColors(colors: Iterable<number>) {
		const next = new Set(hidden);
		for (const c of colors) next.delete(c);
		if (next.size !== hidden.size) hidden = next;
	}

	function chosenNotes(): RollNote[] {
		return draft.notes.filter((n) => selected.has(n.id));
	}

	/** Deletes the selected notes; with none selected, the ones just entered from the piano (the cursor goes back to enter them again) */
	function deleteSelected() {
		const entered = lastEntered;
		if (!selected.size && entered) {
			commit({ ...draft, notes: draft.notes.filter((n) => !entered.ids.has(n.id)) });
			cursor = entered.start;
			lastEntered = null;
			return;
		}
		if (!selected.size) return;
		commit({ ...draft, notes: draft.notes.filter((n) => !selected.has(n.id)) });
		selected = new Set();
	}

	function chooseLength(ticks: number) {
		length = ticks;
		if (selected.size) commit({ ...draft, notes: setLength(draft.notes, selected, newLength, limit) });
	}

	function toggleDotted() {
		dotted = !dotted;
		if (selected.size) commit({ ...draft, notes: setLength(draft.notes, selected, newLength, limit) });
	}

	function chooseColor(index: number) {
		color = index;
		showColors([index]);
		if (selected.size) commit({ ...draft, notes: setColor(draft.notes, selected, index) });
	}

	function moveSelected(ticks: number, keys: number) {
		if (!selected.size) {
			if (keys === 0) setCursor(cursor + ticks);
			return;
		}
		const moved = moveNotes(draft.notes, selected, ticks, keys, limit);
		if (!moved.ticks && !moved.keys) return;
		commit({ ...draft, notes: moved.notes });
		const first = moved.notes.filter((n) => selected.has(n.id)).sort((a, b) => a.start - b.start)[0]!;
		if (moved.keys) piano.play([first.key]);
		roll.revealKey(first.key);
		roll.revealTick(first.start);
	}

	function setCursor(tick: number) {
		cursor = Math.max(0, Math.min(snap(tick, 1), limit - 1));
		roll?.revealTick(cursor);
	}

	let clipboard: SongNote[] = [];
	function copy() {
		clipboard = withoutIds(chosenNotes());
	}
	function cut() {
		copy();
		deleteSelected();
	}
	function paste() {
		const copies = placeCopies(clipboard, cursor, limit);
		if (!copies.length) return;
		commit({ ...draft, notes: [...draft.notes, ...copies] });
		selected = new Set(copies.map((n) => n.id));
		showColors(copies.map((n) => n.color));
	}
	/** A copy of the selection right after it (from its first note's start to its last note's end, on the grid) */
	function duplicate() {
		const chosen = chosenNotes();
		if (!chosen.length) return;
		const start = Math.min(...chosen.map((n) => n.start));
		const end = Math.max(...chosen.map((n) => n.start + n.length));
		const copies = placeCopies(withoutIds(chosen), start + Math.ceil((end - start) / grid) * grid, limit);
		commit({ ...draft, notes: [...draft.notes, ...copies] });
		selected = new Set(copies.map((n) => n.id));
	}

	// ------------------------------------------------------------------ entering from the piano

	/** The notes the piano entered last (Backspace takes them back) */
	let lastEntered = $state.raw<{ ids: Set<number>; start: number } | null>(null);
	/** The octave the entering piano starts on (C of it) */
	let entryLow = $state(48);

	function enter(key: number) {
		const note: RollNote = { key, start: cursor, length: Math.min(newLength, limit - cursor), color, id: noteId() };
		commit({ ...draft, notes: [...draft.notes, note] });
		showColors([color]);
		// (not selected: the length and color chosen next are for the next note)
		selected = new Set();
		if (chord) {
			lastEntered = lastEntered?.start === cursor ? { ids: new Set([...lastEntered.ids, note.id]), start: cursor } : { ids: new Set([note.id]), start: cursor };
		} else {
			lastEntered = { ids: new Set([note.id]), start: cursor };
			setCursor(cursor + newLength);
		}
		roll.revealKey(key);
	}

	/** A rest: the cursor moves on by the length */
	function rest() {
		setCursor(cursor + newLength);
		lastEntered = null;
	}

	// ------------------------------------------------------------------ song settings

	function setTitle(title: string) {
		commit({ ...draft, title: title.slice(0, MAX_TITLE) });
	}

	function setTempo(value: number) {
		if (!Number.isFinite(value)) return;
		commit({ ...draft, tempo: Math.round(Math.max(MIN_TEMPO, Math.min(MAX_TEMPO, value))) });
	}

	const METERS = ['2/4', '3/4', '4/4', '5/4', '6/4', '2/2', '3/8', '6/8', '7/8', '9/8', '12/8'];
	function setMeter(text: string) {
		const [top, bottom] = text.split('/').map(Number);
		const meter = { top: top!, bottom: bottom! };
		// (notes past the new limit can't exist: limits are thousands of measures, so this is theory)
		commit({ ...draft, meter, notes: draft.notes.filter((n) => n.start + n.length <= maxTick(meter)) });
	}

	/** Deletes the song at once (as every app: no question; the notice offers Undo, which brings back its last edits too) */
	function deleteThisSong() {
		menuOpen = false;
		void attempt(notices.error.bind(notices), async () => {
			await save();
			deleting = true;
			await workspace.edit(`Delete “${songTitle(draft)}”`, (d) => deleteSong(d, id));
			notices.info(`Deleted “${songTitle(draft)}”.`, true);
			onexit();
		});
	}

	// ------------------------------------------------------------------ playing

	const player = new SongPlayer(untrack(() => ({ tempo: draft.tempo, meter: draft.meter, notes: withoutIds(draft.notes) })));
	player.countIn = false;
	player.muted = new Set(loadPrefs(id).muted);
	$effect(() => savePrefs(id, { muted: [...player.muted], hidden: [...hidden] }));
	const usedColors = $derived([...new Set(draft.notes.map((n) => n.color))].sort((a, b) => a - b));
	$effect(() => {
		const notes = withoutIds(draft.notes);
		untrack(() => player.setSong({ tempo: draft.tempo, meter: draft.meter, notes }));
	});

	function togglePlay() {
		if (player.playing) {
			player.pause();
			return;
		}
		player.tick = cursor;
		player.play();
	}

	// ------------------------------------------------------------------ keys

	$effect(() =>
		shortcuts.add([
			{ keys: [' '], description: 'Play from the cursor, or stop', group: 'Note editor', run: togglePlay },
			{ keys: ['Mod+z'], description: 'Undo', group: 'Note editor', run: undo },
			{ keys: ['Mod+Shift+z', 'Mod+y'], description: 'Redo', group: 'Note editor', run: redo },
			{ keys: ['Delete', 'Backspace'], description: 'Delete the selected notes', group: 'Note editor', run: deleteSelected },
			{ keys: ['Mod+a'], description: 'Select all notes', group: 'Note editor', run: () => (selected = new Set(draft.notes.filter((n) => !hidden.has(n.color)).map((n) => n.id))) },
			{ keys: ['Escape'], description: 'Select nothing', group: 'Note editor', run: () => (selected = new Set()) },
			{ keys: ['Mod+c'], description: 'Copy', group: 'Note editor', run: copy },
			{ keys: ['Mod+x'], description: 'Cut', group: 'Note editor', run: cut },
			{ keys: ['Mod+v'], description: 'Paste at the cursor', group: 'Note editor', run: paste },
			{ keys: ['Mod+d'], description: 'Duplicate the selection after itself', group: 'Note editor', run: duplicate },
			{ keys: ['ArrowUp'], description: 'Selected notes a half step up', group: 'Note editor', repeat: true, run: () => moveSelected(0, 1) },
			{ keys: ['ArrowDown'], description: 'Selected notes a half step down', group: 'Note editor', repeat: true, run: () => moveSelected(0, -1) },
			{ keys: ['Shift+ArrowUp'], description: 'Selected notes an octave up', group: 'Note editor', repeat: true, run: () => moveSelected(0, 12) },
			{ keys: ['Shift+ArrowDown'], description: 'Selected notes an octave down', group: 'Note editor', repeat: true, run: () => moveSelected(0, -12) },
			{ keys: ['ArrowLeft'], description: 'Selected notes (or the cursor) a grid step earlier', group: 'Note editor', repeat: true, run: () => moveSelected(-grid, 0) },
			{ keys: ['ArrowRight'], description: 'Selected notes (or the cursor) a grid step later', group: 'Note editor', repeat: true, run: () => moveSelected(grid, 0) },
			{ keys: ['Shift+ArrowLeft'], description: 'A measure earlier', group: 'Note editor', repeat: true, run: () => moveSelected(-measure, 0) },
			{ keys: ['Shift+ArrowRight'], description: 'A measure later', group: 'Note editor', repeat: true, run: () => moveSelected(measure, 0) },
			{ keys: ['Home'], description: 'Cursor to the start', group: 'Note editor', run: () => setCursor(0) },
			{ keys: ['1', '2', '3', '4', '5', '6', '7', '8'], keysLabel: '1–8', description: 'Color (of new and selected notes)', group: 'Note editor', run: (e) => chooseColor(Number(e.key) - 1) },
			{ keys: ['.'], description: 'Dotted length on or off', group: 'Note editor', run: toggleDotted },
			{ keys: ['Mod+=', 'Mod++'], description: 'Zoom in', group: 'Note editor', repeat: true, run: () => roll.zoom(1.25) },
			{ keys: ['Mod+-'], description: 'Zoom out', group: 'Note editor', repeat: true, run: () => roll.zoom(0.8) },
		]),
	);

	onMount(() => {
		const range = keyRange(draft.notes);
		roll.showKey(range ? Math.round((range.low + range.high) / 2) : 62);
	});

	const meterText = $derived(`${draft.meter.top}/${draft.meter.bottom}`);
</script>

<div class="editor">
	<PageBar backLabel="Back to the songs" onback={onexit}>
		{#snippet title()}
			<input class="title-field" type="text" aria-label="Title" placeholder="Untitled song" maxlength={MAX_TITLE} value={draft.title} onchange={(e) => setTitle(e.currentTarget.value)} />
		{/snippet}
		<button class="primary play-along" onclick={() => (void save(), onplay())}><PlayIcon /><span>Play along</span></button>
	</PageBar>

	<div class="tools">
		<div class="group">
			<button class="square" aria-label={player.playing ? 'Stop' : 'Play from the cursor'} title={player.playing ? 'Stop (Space)' : 'Play from the cursor (Space)'} onclick={togglePlay}>
				{#if player.playing}<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="1.5" /></svg>{:else}<PlayIcon />{/if}
			</button>
			<button class="square" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onclick={undo}>↶</button>
			<button class="square" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onclick={redo}>↷</button>
			<button class="square" aria-label="Delete the selected notes" title="Delete (Del)" disabled={!selected.size && !lastEntered} onclick={deleteSelected}>
				<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>
			</button>
		</div>
		<label class="field">
			<span>♩ =</span>
			<input type="number" min={MIN_TEMPO} max={MAX_TEMPO} value={draft.tempo} aria-label="Tempo (quarter notes per minute)" onchange={(e) => setTempo(e.currentTarget.valueAsNumber)} />
		</label>
		<label class="field">
			<span>Time</span>
			<select value={meterText} aria-label="Time signature" onchange={(e) => setMeter(e.currentTarget.value)}>
				{#each METERS.includes(meterText) ? METERS : [meterText, ...METERS] as m (m)}<option value={m}>{m}</option>{/each}
			</select>
		</label>
		<label class="field">
			<span>Grid</span>
			<select bind:value={grid} aria-label="Grid">
				{#each GRIDS as g (g.ticks)}<option value={g.ticks}>{g.name}</option>{/each}
			</select>
		</label>
		<div class="group lengths" role="group" aria-label="Note length">
			{#each LENGTHS as l (l.ticks)}
				<button class="square length" aria-pressed={length === l.ticks} aria-label={`${l.name} note`} title={`${l.name} note`} onclick={() => chooseLength(l.ticks)}>
					<NoteIcon value={l.name} />
				</button>
			{/each}
			<button class="square length" aria-pressed={dotted} aria-label="Dotted" title="Dotted (.)" onclick={toggleDotted}><span class="dot">•</span></button>
		</div>
		<div class="group colors" role="group" aria-label="Note color">
			{#each NOTE_COLORS as c, i (i)}
				<button class="swatch" class:hidden-color={hidden.has(i)} aria-pressed={color === i} aria-label={hidden.has(i) ? `${c.name} (hidden)` : c.name} title={`${c.name} (${i + 1})${hidden.has(i) ? ': hidden' : ''}`} style:--swatch={c.value} onclick={() => chooseColor(i)}></button>
			{/each}
			<button class="square" aria-label="Colors shown and played" title="Colors shown and played" onclick={() => (colorsOpen = true)}>
				<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
			</button>
		</div>
		<div class="group end">
			<button class="square" aria-label="Zoom out" title="Zoom out (Ctrl+−, Ctrl+wheel)" onclick={() => roll.zoom(0.8)}>−</button>
			<button class="square" aria-label="Zoom in" title="Zoom in (Ctrl+=, Ctrl+wheel)" onclick={() => roll.zoom(1.25)}>+</button>
			<div class="menu-anchor">
				<button class="square" aria-label="More" title="More" aria-haspopup="menu" aria-expanded={menuOpen} onclick={() => (menuOpen = !menuOpen)}>
					<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></svg>
				</button>
				{#if menuOpen}
					<div class="menu" role="menu" {@attach closeOutside}>
						<button role="menuitem" onclick={exportFile}>Export as MIDI file</button>
						<button role="menuitem" class="danger-text" onclick={deleteThisSong}>Delete this song</button>
					</div>
				{/if}
			</div>
		</div>
	</div>

	<PianoRoll
		bind:this={roll}
		bind:pxPerTick
		notes={draft.notes}
		{hidden}
		{selected}
		meter={draft.meter}
		{grid}
		measures={shownMeasures}
		{cursor}
		playhead={player.playing ? Math.max(0, player.tick) : null}
		newNote={{ length: newLength, color }}
		onnotes={setNotes}
		onselect={(ids) => ((selected = ids), (lastEntered = null))}
		oncursor={(t) => (cursor = t)}
		onpreview={(key) => piano.play([key])}
	/>

	<div class="entry">
		<div class="entry-tools">
			<span class="muted hint">{touchFirst ? 'Tap' : 'Click'} keys to enter notes at the cursor ({measures} {measures === 1 ? 'measure' : 'measures'})</span>
			<button class="toggle" aria-pressed={chord} title="Notes stay at the cursor, to enter a chord" onclick={() => ((chord = !chord), (lastEntered = null))}>Chord</button>
			<button onclick={rest} title="Move the cursor on by the length">Rest</button>
			<button class="square" aria-label="An octave lower" disabled={entryLow <= 24} onclick={() => (entryLow -= 12)}>‹</button>
			<button class="square" aria-label="An octave higher" disabled={entryLow >= 84} onclick={() => (entryLow += 12)}>›</button>
		</div>
		<Piano low={entryLow} high={entryLow + 24} labels="c" sound={true} onpress={enter} />
	</div>
</div>

{#if colorsOpen}
	<Modal title="Colors" compact onclose={() => (colorsOpen = false)}>
		{#if usedColors.length}
			<ColorChoices colors={usedColors} muted={player.muted} {hidden} onmuted={(m) => (player.muted = m)} onhidden={setHidden} />
		{:else}
			<p class="muted">This song has no notes yet.</p>
		{/if}
	</Modal>
{/if}

<style>
	.editor {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		height: calc(100dvh - var(--header-height, 4rem) - max(1rem, env(safe-area-inset-bottom)));
		min-height: 30rem;
		padding: 0.5rem max(0.75rem, env(safe-area-inset-left)) 0;
	}
	.title-field {
		flex: 1;
		min-width: 0;
		font-size: 1.15rem;
		font-weight: 600;
	}
	.play-along {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		white-space: nowrap;
	}
	.play-along :global(svg) {
		width: 1rem;
		height: 1rem;
	}
	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 0.9rem;
	}
	.group {
		display: flex;
		align-items: center;
		gap: 0.25rem;
	}
	.group.end {
		margin-left: auto;
	}
	.square {
		min-width: var(--tap);
		padding: 0;
		display: grid;
		place-items: center;
		font-size: 1.15rem;
	}
	.square svg,
	.square :global(svg) {
		width: 1.1rem;
		height: 1.1rem;
		fill: currentColor;
	}
	.square svg[fill='none'] {
		fill: none;
	}
	.field {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		white-space: nowrap;
	}
	.field input {
		width: 4.2rem;
	}
	.dot {
		font-size: 1.4rem;
		line-height: 1;
	}
	[aria-pressed='true'] {
		background: var(--accent-soft);
		border-color: var(--accent);
	}
	.swatch {
		width: 1.6rem;
		min-width: 1.6rem;
		height: 1.6rem;
		min-height: 1.6rem;
		padding: 0;
		border-radius: 50%;
		background: var(--swatch) !important;
		border: 2px solid transparent;
	}
	.swatch[aria-pressed='true'] {
		border-color: var(--text);
		box-shadow: 0 0 0 2px var(--surface) inset;
	}
	/* a hidden color: faded and struck through */
	.swatch.hidden-color {
		background: linear-gradient(to top right, transparent calc(50% - 1.5px), var(--surface) calc(50% - 1.5px), var(--surface) calc(50% + 1.5px), transparent calc(50% + 1.5px)), var(--swatch) !important;
		opacity: 0.45;
	}
	.entry {
		display: grid;
		gap: 0.35rem;
	}
	.entry-tools {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		flex-wrap: wrap;
	}
	.hint {
		font-size: 0.85rem;
		margin-right: auto;
	}
	.entry :global(.keys) {
		height: min(6rem, 100cqw / var(--whites) * 4.6);
	}
	.toggle[aria-pressed='true'] {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--accent-text);
	}
	.menu-anchor {
		position: relative;
	}
	.menu {
		position: absolute;
		right: 0;
		top: calc(100% + 0.3rem);
		z-index: 5;
		min-width: 12rem;
		display: grid;
		padding: 0.3rem;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.5rem;
		box-shadow: 0 6px 20px rgb(0 0 0 / 0.18);
	}
	.menu button {
		border: none;
		background: none;
		text-align: left;
		padding: 0.5rem 0.75rem;
		border-radius: 0.35rem;
	}
	@media (hover: hover) {
		.menu button:hover {
			background: var(--accent-soft);
		}
	}
	.danger-text {
		color: var(--negative);
	}
</style>
