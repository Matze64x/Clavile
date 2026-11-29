<!--
	Picks a level (the points a round is worth) on a wheel turned sideways, like the iOS clock's
	pickers: the values sit on a strip that scrolls and snaps, the one in the middle is chosen. Only
	the levels offered are on it, so it stops at both ends (no wrapping). Tapping a value turns the
	wheel to it.

	Native scrolling with scroll snapping does the work: no script runs per frame. Browsers with
	scroll-driven animations also tilt and fade the values toward the edges, like a drum.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { Level } from '../../course/catalog';

	let { levels, value, label, onchange }: { levels: readonly Level[]; value: Level; label: string; onchange: (level: Level) => void } = $props();

	let strip: HTMLDivElement;
	/** The value in the middle right now (follows the scrolling; `value` changes once it settles) */
	let centered = $state<Level | null>(null);
	const shown = $derived(centered ?? value);
	let settle: ReturnType<typeof setTimeout> | undefined;

	const text = (level: Level) => `${level} ${level === 1 ? 'point' : 'points'}`;

	function itemOf(level: Level): HTMLElement | null {
		return strip.querySelector<HTMLElement>(`[data-level="${level}"]`);
	}

	/** Scroll position that puts a value in the middle */
	function offsetOf(level: Level): number {
		const item = itemOf(level);
		return item ? item.offsetLeft + item.offsetWidth / 2 - strip.clientWidth / 2 : 0;
	}

	/** The value nearest the middle */
	function middle(): Level {
		const center = strip.scrollLeft + strip.clientWidth / 2;
		let best = levels[0]!;
		let distance = Infinity;
		for (const level of levels) {
			const item = itemOf(level);
			if (!item) continue;
			const d = Math.abs(item.offsetLeft + item.offsetWidth / 2 - center);
			if (d < distance) [best, distance] = [level, d];
		}
		return best;
	}

	function onscroll() {
		centered = middle();
		clearTimeout(settle);
		settle = setTimeout(() => {
			const level = middle();
			centered = null;
			if (level !== value) onchange(level);
		}, 120);
	}

	function pick(level: Level) {
		if (level !== value) onchange(level);
		strip.scrollTo({ left: offsetOf(level), behavior: 'smooth' });
	}

	onMount(() => {
		strip.scrollLeft = offsetOf(value);
		return () => clearTimeout(settle);
	});
</script>

<div class="wheel" role="group" aria-label={label}>
	<div class="strip" bind:this={strip} {onscroll}>
		<!-- (room so the first and last values can reach the middle; padding at the end doesn't count as scroll room in Firefox) -->
		<span class="spacer"></span>
		{#each levels as level (level)}
			<button
				class="item"
				class:chosen={level === shown}
				data-level={level}
				aria-label={text(level)}
				aria-pressed={level === value}
				onclick={() => pick(level)}>{level}</button
			>
		{/each}
		<span class="spacer"></span>
	</div>
	<span class="unit" aria-hidden="true">{shown === 1 ? 'pt' : 'pts'}</span>
</div>

<style>
	.wheel {
		position: relative;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
	}
	.strip {
		--item: 2.3rem;
		flex: 1;
		min-width: 0;
		display: flex;
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		overscroll-behavior-x: contain;
		/* the chosen value's frame, fixed in the middle */
		background: linear-gradient(var(--accent-soft), var(--accent-soft)) center / var(--item) 100% no-repeat;
		border-radius: 0.6rem;
		mask-image: linear-gradient(to right, transparent, #000 20%, #000 80%, transparent);
		perspective: 30rem;
		touch-action: pan-x;
	}
	.spacer {
		flex: none;
		width: calc(50% - var(--item) / 2);
	}
	.item {
		flex: none;
		width: var(--item);
		min-height: var(--tap);
		padding: 0;
		border: none;
		background: none;
		scroll-snap-align: center;
		font-size: 1.15rem;
		font-variant-numeric: tabular-nums;
		color: var(--muted);
	}
	.item.chosen {
		color: var(--accent);
		font-weight: 700;
	}
	.unit {
		flex: none;
		width: 1.8em;
		color: var(--muted);
	}
	/* a drum: values tilt away and fade toward the edges, driven by the scrolling itself */
	@supports (animation-timeline: view()) {
		.item {
			animation: drum linear both;
			animation-timeline: view(inline);
		}
		@keyframes drum {
			0% {
				transform: rotateY(-70deg) scale(0.8);
			}
			50% {
				transform: none;
			}
			100% {
				transform: rotateY(70deg) scale(0.8);
			}
		}
	}
</style>
