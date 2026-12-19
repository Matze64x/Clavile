<!--
	The note editor's piano roll: keys from top (high) to bottom (low) on the left, time running to the
	right with the measures numbered on top, each note a bar in its color.

	With the mouse (or a finger):
	- on empty space: a new note (the chosen length and color); dragging sideways makes it longer,
	  up or down moves it to another key
	- on a note: selects it; dragging moves it (and the other selected ones); its right end stretches
	  it; Shift or Ctrl adds it to the selection or takes it out; Alt drags a copy
	- Shift or Ctrl on empty space: a frame selecting the notes it touches
	- right-click on a note: deletes it
	- on the measure numbers: puts the cursor (where playing and entering from the keyboard start)
	- Ctrl + wheel: zoom; the keys on the left sound when clicked
	Everything snaps to the grid. Changes are reported live while dragging (`done` false) and once
	more when the drag ends (`done` true: one step to undo).
-->
<script lang="ts">
	import { isBlackKey, octaveOf, pianoKeyName } from '../../music/notes';
	import type { TimeSignature } from '../../music/rhythm';
	import { beatTicks, HIGHEST_KEY, LOWEST_KEY, maxTick, measureTicks } from '../../songs/song';
	import { moveNotes, noteId, notesIn, snap, snapDown, stretchNotes, type RollNote } from '../../songs/roll';
	import { noteColor } from './colors';

	let {
		notes,
		hidden,
		selected,
		meter,
		grid,
		pxPerTick = $bindable(),
		measures,
		cursor,
		playhead,
		newNote,
		onnotes,
		onselect,
		oncursor,
		onpreview,
	}: {
		notes: readonly RollNote[];
		/** Colors not shown: their notes can't be clicked or selected either */
		hidden: ReadonlySet<number>;
		selected: ReadonlySet<number>;
		meter: TimeSignature;
		/** Snap to multiples of this many ticks */
		grid: number;
		/** Horizontal zoom */
		pxPerTick: number;
		/** Measures shown */
		measures: number;
		cursor: number;
		/** Where playing is (null: not playing) */
		playhead: number | null;
		/** What a new note gets */
		newNote: { length: number; color: number };
		onnotes: (notes: readonly RollNote[], done: boolean) => void;
		onselect: (ids: Set<number>) => void;
		oncursor: (tick: number) => void;
		onpreview: (key: number) => void;
	} = $props();

	const ROW = 16;
	const KEYS_WIDTH = 56;
	const RULER = 26;
	const ROWS = HIGHEST_KEY - LOWEST_KEY + 1;
	const height = ROWS * ROW;
	const uid = `roll${Math.random().toString(36).slice(2, 8)}`;

	const measure = $derived(measureTicks(meter));
	const beat = $derived(beatTicks(meter));
	const width = $derived(measures * measure * pxPerTick);
	const limit = $derived(maxTick(meter));
	const shown = $derived(hidden.size ? notes.filter((n) => !hidden.has(n.color)) : notes);
	const keys = Array.from({ length: ROWS }, (_, i) => HIGHEST_KEY - i);

	const yOf = (key: number) => (HIGHEST_KEY - key) * ROW;
	const keyAt = (y: number) => Math.max(LOWEST_KEY, Math.min(HIGHEST_KEY, HIGHEST_KEY - Math.floor(y / ROW)));

	let scroller: HTMLDivElement;
	let svg: SVGSVGElement;

	/** Where the pointer is, in ticks and keys */
	function at(e: PointerEvent | MouseEvent): { tick: number; key: number; x: number; y: number } {
		const rect = svg.getBoundingClientRect();
		const x = e.clientX - rect.left;
		const y = e.clientY - rect.top;
		return { tick: Math.max(0, x / pxPerTick), key: keyAt(y), x, y };
	}

	/** The note under the pointer (selected ones first, then the latest drawn) and whether it's at its right end */
	function hit(e: PointerEvent | MouseEvent): { note: RollNote; edge: boolean } | null {
		const p = at(e);
		const under = shown.filter((n) => n.key === p.key && p.tick >= n.start && p.tick < n.start + n.length);
		const note = under.findLast((n) => selected.has(n.id)) ?? under.at(-1);
		if (!note) return null;
		const right = (note.start + note.length) * pxPerTick;
		const w = note.length * pxPerTick;
		return { note, edge: right - p.x <= Math.min(7, w / 3) };
	}

	type Drag =
		| { mode: 'move'; from: { x: number; y: number }; original: readonly RollNote[]; ids: Set<number>; anchor: RollNote; lastKey: number; moved: boolean }
		| { mode: 'stretch'; from: { x: number; y: number }; original: readonly RollNote[]; ids: Set<number>; anchor: RollNote; moved: boolean }
		| { mode: 'draw'; from: { x: number; y: number }; original: readonly RollNote[]; note: RollNote; lastKey: number; moved: boolean }
		| { mode: 'frame'; from: { x: number; y: number; tick: number; key: number }; to: { tick: number; key: number }; base: Set<number> };
	let drag = $state.raw<Drag | null>(null);
	let hover = $state<'edge' | 'note' | 'empty'>('empty');

	function onpointerdown(e: PointerEvent) {
		if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;
		e.preventDefault();
		svg.setPointerCapture(e.pointerId);
		const p = at(e);
		const target = hit(e);
		const adding = e.shiftKey || e.ctrlKey || e.metaKey;
		if (e.button === 2) {
			if (target) {
				onnotes(notes.filter((n) => n.id !== target.note.id), true);
				if (selected.has(target.note.id)) onselect(new Set([...selected].filter((id) => id !== target.note.id)));
			}
			return;
		}
		if (target) {
			let ids: Set<number>;
			if (adding) {
				ids = new Set(selected);
				if (ids.has(target.note.id)) {
					ids.delete(target.note.id);
					onselect(ids);
					return;
				}
				ids.add(target.note.id);
			} else ids = selected.has(target.note.id) ? new Set(selected) : new Set([target.note.id]);
			let original = notes;
			let anchor = target.note;
			// Alt: drag copies, the originals stay
			if (e.altKey && !target.edge) {
				const copies = notes.filter((n) => ids.has(n.id)).map((n) => ({ ...n, id: noteId() }));
				anchor = copies[notes.filter((n) => ids.has(n.id)).findIndex((n) => n.id === target.note.id)]!;
				original = [...notes, ...copies];
				ids = new Set(copies.map((n) => n.id));
				onnotes(original, false);
			}
			onselect(ids);
			onpreview(anchor.key);
			drag = target.edge ? { mode: 'stretch', from: p, original, ids, anchor, moved: false } : { mode: 'move', from: p, original, ids, anchor, lastKey: anchor.key, moved: original !== notes };
			return;
		}
		if (adding) {
			drag = { mode: 'frame', from: p, to: { tick: p.tick, key: p.key }, base: new Set(selected) };
			return;
		}
		const note: RollNote = { key: p.key, start: Math.min(snapDown(p.tick, grid), limit - grid), length: newNote.length, color: newNote.color, id: noteId() };
		const original = notes;
		onnotes([...notes, note], false);
		onselect(new Set([note.id]));
		onpreview(note.key);
		drag = { mode: 'draw', from: p, original, note, lastKey: note.key, moved: false };
	}

	function onpointermove(e: PointerEvent) {
		if (!drag) {
			const target = hit(e);
			hover = !target ? 'empty' : target.edge ? 'edge' : 'note';
			return;
		}
		const p = at(e);
		const d = drag;
		if (d.mode === 'frame') {
			drag = { ...d, to: { tick: p.tick, key: p.key } };
			const inside = notesIn(shown, Math.min(d.from.tick, p.tick), Math.max(d.from.tick, p.tick), Math.min(d.from.key, p.key), Math.max(d.from.key, p.key));
			onselect(new Set([...d.base, ...inside.map((n) => n.id)]));
			return;
		}
		const dx = p.x - d.from.x;
		const dy = p.y - d.from.y;
		if (!d.moved && Math.hypot(dx, dy) < 4) return;
		if (d.mode === 'move') {
			// (the grabbed note snaps to the grid; the others keep their distance to it)
			const ticks = snap(d.anchor.start + dx / pxPerTick, grid) - d.anchor.start;
			const keys = Math.round(-dy / ROW);
			const moved = moveNotes(d.original, d.ids, ticks, keys, limit);
			const key = d.anchor.key + moved.keys;
			if (key !== d.lastKey) onpreview(key);
			drag = { ...d, lastKey: key, moved: true };
			onnotes(moved.notes, false);
		} else if (d.mode === 'stretch') {
			const end = Math.max(d.anchor.start + grid, snap(d.anchor.start + d.anchor.length + dx / pxPerTick, grid));
			drag = { ...d, moved: true };
			onnotes(stretchNotes(d.original, d.ids, end - d.anchor.start - d.anchor.length, grid, limit), false);
		} else {
			const length = Math.max(d.note.length, Math.ceil((p.tick - d.note.start) / grid) * grid);
			const key = keyAt(p.y);
			if (key !== d.lastKey) onpreview(key);
			drag = { ...d, lastKey: key, moved: true };
			onnotes([...d.original, { ...d.note, key, length: Math.min(length, limit - d.note.start) }], false);
		}
	}

	function onpointerup() {
		const d = drag;
		drag = null;
		if (!d || d.mode === 'frame') return;
		if (d.mode === 'draw' || d.moved) onnotes([...notes], true);
	}

	// --------------------------------------------------------------------------- the ruler

	let rulerDrag = false;
	function onRulerDown(e: PointerEvent) {
		if (e.pointerType === 'mouse' && e.button !== 0) return;
		rulerDrag = true;
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
		onRulerMove(e);
	}
	function onRulerMove(e: PointerEvent) {
		if (!rulerDrag) return;
		const rect = (e.currentTarget as Element).getBoundingClientRect();
		oncursor(Math.max(0, snap((e.clientX - rect.left) / pxPerTick, grid)));
	}

	// --------------------------------------------------------------------------- zoom and scrolling

	export function zoom(factor: number, anchorX = scroller.clientWidth / 2) {
		const tick = (scroller.scrollLeft + anchorX - KEYS_WIDTH) / pxPerTick;
		pxPerTick = Math.max(0.5, Math.min(12, pxPerTick * factor));
		queueMicrotask(() => (scroller.scrollLeft = tick * pxPerTick - anchorX + KEYS_WIDTH));
	}

	function onwheel(e: WheelEvent) {
		if (!e.ctrlKey && !e.metaKey) return;
		e.preventDefault();
		zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - scroller.getBoundingClientRect().left);
	}

	/** Shows a key in the middle (on opening: the song's notes, else middle C) */
	export function showKey(key: number) {
		scroller.scrollTop = yOf(key) + RULER - scroller.clientHeight / 2;
	}

	// while playing, the view follows
	$effect(() => {
		if (playhead === null || !scroller) return;
		const x = playhead * pxPerTick;
		const view = scroller.clientWidth - KEYS_WIDTH;
		if (x < scroller.scrollLeft || x > scroller.scrollLeft + view - 40) scroller.scrollLeft = Math.max(0, x - view * 0.2);
	});

	/** Keeps the cursor in view when it moves by keys or entering notes */
	export function revealTick(tick: number) {
		const x = tick * pxPerTick;
		const view = scroller.clientWidth - KEYS_WIDTH;
		if (x < scroller.scrollLeft + 20 || x > scroller.scrollLeft + view - 60) scroller.scrollLeft = Math.max(0, x - view * 0.3);
	}

	/** Keeps a key in view (moving notes by keys) */
	export function revealKey(key: number) {
		const y = yOf(key);
		const view = scroller.clientHeight - RULER;
		if (y < scroller.scrollTop || y + ROW > scroller.scrollTop + view) scroller.scrollTop = y - view / 2;
	}

	const frame = $derived.by(() => {
		if (drag?.mode !== 'frame') return null;
		const [t0, t1] = [Math.min(drag.from.tick, drag.to.tick), Math.max(drag.from.tick, drag.to.tick)];
		const [k0, k1] = [Math.min(drag.from.key, drag.to.key), Math.max(drag.from.key, drag.to.key)];
		return { x: t0 * pxPerTick, y: yOf(k1), w: (t1 - t0) * pxPerTick, h: (k1 - k0 + 1) * ROW };
	});
	const measurePx = $derived(measure * pxPerTick);
	const labelEvery = $derived([1, 2, 4, 8, 16].find((n) => measurePx * n >= 28) ?? 32);
</script>

<div class="scroller" bind:this={scroller} {onwheel}>
	<div class="inner" style:width={`${KEYS_WIDTH + width}px`} style:height={`${RULER + height}px`} style:--keys={`${KEYS_WIDTH}px`} style:--ruler={`${RULER}px`}>
		<div class="corner"></div>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="ruler" title="Put the cursor here" onpointerdown={onRulerDown} onpointermove={onRulerMove} onpointerup={() => (rulerDrag = false)} onpointercancel={() => (rulerDrag = false)}>
			{#each { length: measures } as _, m (m)}
				<span class="measure" class:numbered={m % labelEvery === 0} style:left={`${m * measurePx}px`}>{#if m % labelEvery === 0}{m + 1}{/if}</span>
			{/each}
			<span class="cursor-mark" style:left={`${cursor * pxPerTick}px`}></span>
		</div>
		<div class="keys" role="group" aria-label="Keys">
			{#each keys as key (key)}
				<button class="key" class:black={isBlackKey(key)} class:c={key % 12 === 0} tabindex="-1" aria-label={`${pianoKeyName(key)}${octaveOf(key)}`} onpointerdown={() => onpreview(key)}>
					{#if key % 12 === 0}C{octaveOf(key)}{/if}
				</button>
			{/each}
		</div>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<svg
			bind:this={svg}
			class="grid mode-{drag ? drag.mode : hover}"
			width={width}
			{height}
			onpointerdown={onpointerdown}
			onpointermove={onpointermove}
			onpointerup={onpointerup}
			onpointercancel={onpointerup}
			oncontextmenu={(e) => e.preventDefault()}
		>
			<defs>
				<pattern id={`${uid}-rows`} width="16" height={12 * ROW} patternUnits="userSpaceOnUse">
					{#each [2, 4, 6, 9, 11] as r (r)}<rect y={r * ROW} width="16" height={ROW} class="black-row" />{/each}
					<rect y={ROW - 1} width="16" height="1" class="octave-line" />
					<rect y={8 * ROW - 1} width="16" height="1" class="ef-line" />
				</pattern>
				<pattern id={`${uid}-cols`} width={measurePx} height="16" patternUnits="userSpaceOnUse">
					{#each { length: Math.round(measure / grid) } as _, i (i)}
						{@const x = i * grid * pxPerTick}
						{@const onBeat = (i * grid) % beat === 0}
						{#if grid * pxPerTick >= 5 || onBeat}<rect {x} width="1" height="16" class={i === 0 ? 'measure-line' : onBeat ? 'beat-line' : 'grid-line'} />{/if}
					{/each}
				</pattern>
			</defs>
			<rect width="100%" height="100%" fill={`url(#${uid}-rows)`} />
			<rect width="100%" height="100%" fill={`url(#${uid}-cols)`} />
			{#each shown as n (n.id)}
				{@const w = Math.max(3, n.length * pxPerTick - 1)}
				<rect class="note" class:selected={selected.has(n.id)} x={n.start * pxPerTick} y={yOf(n.key) + 1} width={w} height={ROW - 2} rx="3" fill={noteColor(n.color)} />
				{#if w > 26}<text class="name" x={n.start * pxPerTick + 4} y={yOf(n.key) + ROW - 4}>{pianoKeyName(n.key)}{octaveOf(n.key)}</text>{/if}
			{/each}
			<rect class="cursor" x={cursor * pxPerTick - 1} width="2" height="100%" />
			{#if playhead !== null}<rect class="playhead" x={playhead * pxPerTick - 1} width="2" height="100%" />{/if}
			{#if frame}<rect class="frame" x={frame.x} y={frame.y} width={frame.w} height={frame.h} />{/if}
		</svg>
	</div>
</div>

<style>
	.scroller {
		overflow: auto;
		min-height: 0;
		flex: 1;
		border: 1px solid var(--border);
		border-radius: 0.5rem;
		background: var(--surface);
		overscroll-behavior: contain;
	}
	.inner {
		display: grid;
		grid-template-columns: var(--keys) auto;
		grid-template-rows: var(--ruler) auto;
		position: relative;
	}
	.corner {
		position: sticky;
		top: 0;
		left: 0;
		z-index: 3;
		background: var(--surface);
		border-bottom: 1px solid var(--border);
		border-right: 1px solid var(--border);
	}
	.ruler {
		position: sticky;
		top: 0;
		z-index: 2;
		background: var(--surface);
		border-bottom: 1px solid var(--border);
		cursor: pointer;
		touch-action: pan-x;
	}
	.measure {
		position: absolute;
		top: 0;
		bottom: 0;
		border-left: 1px solid var(--border);
		padding: 0.3rem 0 0 0.25rem;
		font-size: 0.7rem;
		color: var(--muted);
		pointer-events: none;
	}
	.cursor-mark {
		position: absolute;
		bottom: 0;
		width: 0;
		height: 0;
		transform: translateX(-6px);
		border-left: 6px solid transparent;
		border-right: 6px solid transparent;
		border-top: 9px solid var(--accent);
		pointer-events: none;
	}
	.keys {
		position: sticky;
		left: 0;
		z-index: 2;
		display: grid;
		grid-auto-rows: 16px;
		background: var(--key-white);
		border-right: 1px solid var(--border);
		touch-action: pan-y;
	}
	.key {
		min-height: 0;
		height: 16px;
		padding: 0 0.3rem 0 0;
		border: none;
		border-bottom: 1px solid var(--key-edge);
		border-radius: 0;
		background: var(--key-white);
		color: var(--key-label);
		font-size: 0.65rem;
		text-align: right;
		line-height: 15px;
		cursor: pointer;
	}
	.key.black {
		background: linear-gradient(to right, var(--key-black) 62%, var(--key-white) 62%);
		border-bottom-color: var(--key-black);
	}
	.key.c {
		border-bottom-color: var(--muted);
	}
	.grid {
		display: block;
		touch-action: none;
	}
	.mode-empty,
	.mode-draw {
		cursor: crosshair;
	}
	.mode-note,
	.mode-move {
		cursor: grab;
	}
	.mode-edge,
	.mode-stretch {
		cursor: ew-resize;
	}
	.black-row {
		fill: rgb(128 128 128 / 0.1);
	}
	.octave-line {
		fill: rgb(128 128 128 / 0.45);
	}
	.ef-line {
		fill: rgb(128 128 128 / 0.2);
	}
	.measure-line {
		fill: rgb(128 128 128 / 0.6);
	}
	.beat-line {
		fill: rgb(128 128 128 / 0.28);
	}
	.grid-line {
		fill: rgb(128 128 128 / 0.12);
	}
	.note {
		stroke: rgb(0 0 0 / 0.25);
		stroke-width: 1;
	}
	.note.selected {
		stroke: var(--text);
		stroke-width: 2;
	}
	.name {
		font-size: 9px;
		fill: #121110;
		pointer-events: none;
	}
	.cursor {
		fill: var(--accent);
		pointer-events: none;
	}
	.playhead {
		fill: var(--text);
		pointer-events: none;
	}
	.frame {
		fill: var(--accent-soft);
		stroke: var(--accent);
		stroke-dasharray: 4 3;
		pointer-events: none;
	}
</style>
