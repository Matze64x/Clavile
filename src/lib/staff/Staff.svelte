<!--
	A staff (treble, bass or grand) with a key signature, time signature and whole notes; notes in one
	group are stacked as a chord. Accidentals follow the key signature and the bar: only signs the
	reader needs are drawn. Scales to the width it's given, never taller than `maxHeight`.
-->
<script lang="ts">
	import type { StaffView } from '../../course/quiz';
	import { accidentalPath, bassClef, trebleClef } from './glyphs';
	import { LINE_GAP, layoutStaff } from './layout';

	let { view, label = 'Staff' }: { view: StaffView; label?: string } = $props();

	const layout = $derived(layoutStaff(view));
</script>

<svg class="staff" viewBox={`0 ${layout.minY} ${layout.width} ${layout.height}`} role="img" aria-label={label} style:aspect-ratio={`${layout.width} / ${layout.height}`}>
	{#each layout.staves as staff (staff.top)}
		{#each [0, 1, 2, 3, 4] as i (i)}
			<line class="line" x1="4" x2={layout.width - 2} y1={staff.top + i * LINE_GAP} y2={staff.top + i * LINE_GAP} />
		{/each}
		<line class="line" x1="4" x2="4" y1={staff.top} y2={staff.top + 4 * LINE_GAP} />
		{#if staff.clef === 'treble'}
			<path class="clef" d={trebleClef(24, staff.top + 3 * LINE_GAP)} />
		{:else}
			<path class="clef" d={bassClef(22, staff.top + LINE_GAP)} />
			<circle class="dot" cx="20" cy={staff.top + LINE_GAP + 0.5} r="2.6" />
			<circle class="dot" cx="35" cy={staff.top + LINE_GAP - 5} r="1.7" />
			<circle class="dot" cx="35" cy={staff.top + LINE_GAP + 5} r="1.7" />
		{/if}
	{/each}
	{#if layout.staves.length === 2}
		<!-- the brace's line, joining the staves -->
		<line class="line" x1="2" x2="2" y1={layout.staves[0]!.top} y2={layout.staves[1]!.top + 4 * LINE_GAP} stroke-width="2.4" />
	{/if}
	{#each layout.signature as s, i (i)}
		{@const glyph = accidentalPath(s.acc, s.x, s.y)}
		<path class="thin" d={glyph.thin} /><path class="thick" d={glyph.thick} />
	{/each}
	{#if layout.time}
		{#each layout.staves as staff (staff.top)}
			<text class="time" x={layout.time.x} y={staff.top + 2 * LINE_GAP - 1}>{layout.time.top}</text>
			<text class="time" x={layout.time.x} y={staff.top + 4 * LINE_GAP - 1}>{layout.time.bottom}</text>
		{/each}
	{/if}
	{#each layout.notes as note, i (i)}
		{#each note.ledgers as y (y)}
			<line class="ledger" x1={note.x - 9} x2={note.x + 9} y1={y} y2={y} />
		{/each}
		{#if note.accidental !== null}
			{@const glyph = accidentalPath(note.accidental, note.accidentalX, note.y)}
			<path class="thin" d={glyph.thin} /><path class="thick" d={glyph.thick} />
		{/if}
		<ellipse class="head" cx={note.x} cy={note.y} rx="6.4" ry="4.4" transform={`rotate(-20 ${note.x} ${note.y})`} />
		<ellipse class="hole" cx={note.x} cy={note.y} rx="3.2" ry="2.1" transform={`rotate(-60 ${note.x} ${note.y})`} />
	{/each}
</svg>

<style>
	.staff {
		display: block;
		width: 100%;
		max-height: 100%;
		color: var(--staff-ink);
	}
	.line,
	.ledger {
		stroke: var(--staff-line);
		stroke-width: 1;
	}
	.ledger {
		stroke: var(--staff-ink);
		stroke-width: 1.2;
	}
	.clef {
		fill: none;
		stroke: currentColor;
		stroke-width: 2.2;
		stroke-linecap: round;
	}
	.dot {
		fill: currentColor;
	}
	.thin {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.3;
	}
	.thick {
		fill: none;
		stroke: currentColor;
		stroke-width: 2.8;
	}
	.time {
		fill: currentColor;
		font: 700 20px Georgia, 'Times New Roman', serif;
		text-anchor: middle;
	}
	.head {
		fill: currentColor;
	}
	.hole {
		fill: var(--surface);
	}
</style>
