<!--
	A small picture of each topic (and of mixed practice: a die), so the menu can be scanned without
	reading. Lines in the text colour, the telling detail in the accent; sized by the surrounding CSS.
-->
<script lang="ts">
	import type { TopicKind } from '../../course/catalog';

	let { kind }: { kind: TopicKind | 'random' } = $props();
</script>

<svg class="topic-icon" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
	{#if kind === 'keyboard'}
		<!-- three white keys, two black ones (one lit) -->
		<rect x="3" y="5" width="26" height="22" rx="2.5" stroke-width="2" />
		<path d="M11.67 5v22M20.33 5v22" opacity="0.5" />
		<rect x="8.6" y="5" width="6" height="12" rx="1" fill="currentColor" stroke="none" />
		<rect x="17.4" y="5" width="6" height="12" rx="1" class="accent-fill" stroke="none" />
	{:else if kind === 'reading'}
		<!-- a staff with a note -->
		<path d="M3 8h26M3 13h26M3 18h26M3 23h26" opacity="0.55" />
		<ellipse cx="17" cy="15.5" rx="4" ry="2.9" transform="rotate(-20 17 15.5)" class="accent-fill" stroke="none" />
		<path d="M20.6 14.6V4" stroke-width="1.8" />
	{:else if kind === 'rhythm'}
		<!-- two beamed eighth notes -->
		<ellipse cx="9" cy="24" rx="4" ry="3" transform="rotate(-20 9 24)" fill="currentColor" stroke="none" />
		<ellipse cx="22" cy="21" rx="4" ry="3" transform="rotate(-20 22 21)" class="accent-fill" stroke="none" />
		<path d="M12.6 23V7.5M25.6 20V4.5" stroke-width="1.8" />
		<path d="M12.6 7.5L25.6 4.5V8L12.6 11Z" fill="currentColor" stroke-width="1" />
	{:else if kind === 'scales'}
		<!-- steps going up, the top one lit -->
		<path d="M3 27h6v-5h6v-5h6v-5" stroke-width="2" />
		<rect x="21" y="5" width="8" height="7" rx="1" class="accent-fill" stroke="none" />
	{:else if kind === 'keys'}
		<!-- a sharp -->
		<path d="M12 4v25M20 3v25" stroke-width="2" />
		<path d="M6 13l20-4M6 22l20-4" class="accent" stroke-width="3.6" />
	{:else if kind === 'intervals'}
		<!-- two notes and the distance between them -->
		<circle cx="9" cy="24" r="3.5" fill="currentColor" stroke="none" />
		<circle cx="23" cy="9" r="3.5" class="accent-fill" stroke="none" />
		<path d="M4 5v22M4 5h3M4 27h3" opacity="0.6" />
		<path d="M12 21.5l8-10" stroke-dasharray="2 2.2" />
	{:else if kind === 'chords'}
		<!-- three stacked notes -->
		<path d="M3 9h26M3 16h26M3 23h26" opacity="0.4" />
		<ellipse cx="16" cy="23" rx="4.4" ry="3.1" transform="rotate(-20 16 23)" fill="currentColor" stroke="none" />
		<ellipse cx="16" cy="16" rx="4.4" ry="3.1" transform="rotate(-20 16 16)" class="accent-fill" stroke="none" />
		<ellipse cx="16" cy="9" rx="4.4" ry="3.1" transform="rotate(-20 16 9)" fill="currentColor" stroke="none" />
	{:else if kind === 'harmony'}
		<!-- V → I -->
		<path d="M3 9l4 14 4-14" stroke-width="2.2" />
		<path d="M13.5 16h6m-2.5-3l3 3-3 3" opacity="0.7" />
		<path d="M26 9v14M23.5 9h5M23.5 23h5" class="accent" stroke-width="2.2" />
	{:else if kind === 'modes'}
		<!-- seven notes around a circle, one home -->
		<circle cx="16" cy="16" r="11" opacity="0.4" />
		{#each [0, 1, 2, 3, 4, 5, 6] as i (i)}
			{@const a = (i / 7) * Math.PI * 2 - Math.PI / 2}
			<circle cx={16 + 11 * Math.cos(a)} cy={16 + 11 * Math.sin(a)} r="2.4" class={i === 0 ? 'accent-fill' : ''} fill={i === 0 ? undefined : 'currentColor'} stroke="none" />
		{/each}
	{:else if kind === 'ear'}
		<!-- sound waves reaching an ear -->
		<path d="M14 26c-3 0-4-2-4-4 0-3 4-4 4-8a5 5 0 0 0-10 0" stroke-width="2" />
		<path d="M19 11a5 5 0 0 1 0 10M23 7a10 10 0 0 1 0 18" class="accent" stroke-width="2" />
	{:else}
		<!-- a die -->
		<rect x="4" y="4" width="24" height="24" rx="5" stroke-width="2" />
		<circle cx="11" cy="11" r="2.2" fill="currentColor" stroke="none" />
		<circle cx="16" cy="16" r="2.2" class="accent-fill" stroke="none" />
		<circle cx="21" cy="21" r="2.2" fill="currentColor" stroke="none" />
	{/if}
</svg>

<style>
	.topic-icon {
		display: block;
		flex: none;
		color: var(--text);
	}
	.accent {
		stroke: var(--accent);
	}
	.accent-fill {
		fill: var(--accent);
	}
</style>
