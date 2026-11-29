<!--
	A rhythm on a single line: note values (heads, stems, flags, dots) and rests, after an optional
	time signature. Spaced by length, so longer values take more room.
-->
<script lang="ts">
	import { lengthOf, type RhythmItem } from '../../music/rhythm';

	let { items, time = null, label = 'Rhythm' }: { items: readonly RhythmItem[]; time?: readonly [number, number] | null; label?: string } = $props();

	const Y = 40;
	const layout = $derived.by(() => {
		let x = time ? 46 : 16;
		return items.map((item) => {
			const placed = { item, x };
			x += 26 + 7 * Math.log2(lengthOf(item));
			return placed;
		});
	});
	const width = $derived(Math.max(120, (layout.at(-1)?.x ?? 20) + 40));

	const flags = (item: RhythmItem) => ({ eighth: 1, sixteenth: 2 } as Partial<Record<string, number>>)[item.value] ?? 0;
</script>

<svg class="rhythm" viewBox={`0 0 ${width} 72`} role="img" aria-label={label} style:aspect-ratio={`${width} / 72`}>
	<line class="line" x1="4" x2={width - 4} y1={Y} y2={Y} />
	{#if time}
		<text class="time" x="22" y={Y - 3}>{time[0]}</text>
		<text class="time" x="22" y={Y + 19}>{time[1]}</text>
	{/if}
	{#each layout as { item, x }, i (i)}
		{#if item.rest}
			{#if item.value === 'whole'}
				<rect class="ink" x={x - 6} y={Y} width="12" height="5" />
			{:else if item.value === 'half'}
				<rect class="ink" x={x - 6} y={Y - 5} width="12" height="5" />
			{:else if item.value === 'quarter'}
				<path class="stroke" d={`M${x - 2},${Y - 14} L${x + 3},${Y - 7} L${x - 3},${Y - 1} L${x + 3},${Y + 5} C${x - 4},${Y + 3} ${x - 4},${Y + 10} ${x + 1},${Y + 12}`} />
			{:else}
				<path class="stroke" d={`M${x + 5},${Y - 8} L${x - 1},${Y + 12}`} />
				{#each Array.from({ length: item.value === 'sixteenth' ? 2 : 1 }, (_, k) => k) as k (k)}
					<circle class="ink" cx={x - 2 + k * 1.5} cy={Y - 6 + k * 7} r="2.4" />
					<path class="stroke" d={`M${x - 2 + k * 1.5},${Y - 6 + k * 7} Q${x + 2},${Y - 3 + k * 7} ${x + 5 - k * 1.5},${Y - 8 + k * 7}`} />
				{/each}
			{/if}
		{:else}
			{@const hollow = item.value === 'whole' || item.value === 'half'}
			<ellipse class={hollow ? 'hollow' : 'ink'} cx={x} cy={Y} rx="6" ry="4.3" transform={`rotate(-20 ${x} ${Y})`} />
			{#if item.value !== 'whole'}
				<line class="stem" x1={x + 5.4} x2={x + 5.4} y1={Y - 1.5} y2={Y - 30} />
			{/if}
			{#each Array.from({ length: flags(item) }, (_, k) => k) as k (k)}
				<path class="stroke" d={`M${x + 5.4},${Y - 30 + k * 7} C${x + 10},${Y - 24 + k * 7} ${x + 15},${Y - 21 + k * 7} ${x + 12},${Y - 13 + k * 7}`} />
			{/each}
		{/if}
		{#if item.dotted}
			<circle class="ink" cx={x + 11} cy={Y - 3} r="1.8" />
		{/if}
	{/each}
</svg>

<style>
	.rhythm {
		display: block;
		width: 100%;
		max-height: 100%;
		color: var(--staff-ink);
	}
	.line {
		stroke: var(--staff-line);
	}
	.ink {
		fill: currentColor;
	}
	.hollow {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
	}
	.stem {
		stroke: currentColor;
		stroke-width: 1.3;
	}
	.stroke {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
	}
	.time {
		fill: currentColor;
		font: 700 20px Georgia, 'Times New Roman', serif;
		text-anchor: middle;
	}
</style>
