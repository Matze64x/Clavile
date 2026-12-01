<!--
	The song from start to end, as a bar: where it is (a line), the measures (marks, some numbered),
	and the loop (a shaded range with a handle at each end). A tap or drag on the bar goes there; the
	handles move the loop's ends, a measure at a time. Sized for fingers.
-->
<script lang="ts">
	import type { Loop } from './player.svelte';

	let {
		end,
		measure,
		tick,
		loop,
		onseek,
		onloop,
	}: {
		/** The song's length in ticks (whole measures) */
		end: number;
		/** A measure's length in ticks */
		measure: number;
		tick: number;
		loop: Loop | null;
		onseek: (tick: number) => void;
		onloop: (loop: Loop) => void;
	} = $props();

	let track: HTMLDivElement;
	const measures = $derived(Math.max(1, Math.round(end / measure)));
	/** Number every n-th measure, so the numbers don't crowd */
	let width = $state(300);
	const every = $derived([1, 2, 4, 5, 10, 20, 50, 100].find((n) => (width / measures) * n >= 26) ?? 200);
	const pct = (t: number) => `${(Math.max(0, Math.min(t, end)) / end) * 100}%`;

	type Drag = { what: 'seek' } | { what: 'from' | 'to' };
	let drag: Drag | null = null;

	function tickAt(e: PointerEvent): number {
		const rect = track.getBoundingClientRect();
		return ((e.clientX - rect.left) / rect.width) * end;
	}

	function measureAt(e: PointerEvent): number {
		return Math.round(tickAt(e) / measure);
	}

	function onpointerdown(e: PointerEvent, what: Drag['what']) {
		if (e.pointerType === 'mouse' && e.button !== 0) return;
		e.stopPropagation();
		e.preventDefault();
		drag = { what } as Drag;
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
		move(e);
	}

	function move(e: PointerEvent) {
		if (!drag) return;
		if (drag.what === 'seek') return onseek(Math.max(0, Math.min(end, tickAt(e))));
		if (!loop) return;
		const m = Math.max(0, Math.min(measures, measureAt(e)));
		if (drag.what === 'from') onloop({ from: Math.min(m, loop.to / measure - 1) * measure, to: loop.to });
		else onloop({ from: loop.from, to: Math.max(m, loop.from / measure + 1) * measure });
	}

	function stop() {
		drag = null;
	}

	/** Arrow keys on a handle move it a measure */
	function onkeydown(e: KeyboardEvent, what: 'from' | 'to') {
		if (!loop || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
		e.preventDefault();
		const step = (e.key === 'ArrowLeft' ? -1 : 1) * measure;
		if (what === 'from') onloop({ from: Math.max(0, Math.min(loop.from + step, loop.to - measure)), to: loop.to });
		else onloop({ from: loop.from, to: Math.min(end, Math.max(loop.to + step, loop.from + measure)) });
	}
</script>

<div class="timeline" bind:clientWidth={width}>
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="track" bind:this={track} onpointerdown={(e) => onpointerdown(e, 'seek')} onpointermove={move} onpointerup={stop} onpointercancel={stop}>
		{#each { length: measures + 1 } as _, m (m)}
			{#if m % every === 0 || m === measures}
				<span class="mark" class:numbered={m % every === 0 && m < measures} style:left={pct(m * measure)}>{#if m % every === 0 && m < measures}<span class="num">{m + 1}</span>{/if}</span>
			{/if}
		{/each}
		{#if loop}
			<div class="loop" style:left={pct(loop.from)} style:width={`${((loop.to - loop.from) / end) * 100}%`}></div>
			<button class="handle from" style:left={pct(loop.from)} aria-label={`Loop start: measure ${loop.from / measure + 1}`} onpointerdown={(e) => onpointerdown(e, 'from')} onpointermove={move} onpointerup={stop} onpointercancel={stop} onkeydown={(e) => onkeydown(e, 'from')}></button>
			<button class="handle to" style:left={pct(loop.to)} aria-label={`Loop end: after measure ${loop.to / measure}`} onpointerdown={(e) => onpointerdown(e, 'to')} onpointermove={move} onpointerup={stop} onpointercancel={stop} onkeydown={(e) => onkeydown(e, 'to')}></button>
		{/if}
		<div class="head" style:left={pct(tick)}></div>
	</div>
</div>

<style>
	.timeline {
		touch-action: none;
		padding: 0 0.6rem;
	}
	.track {
		position: relative;
		height: 2.4rem;
		cursor: pointer;
	}
	/* the bar itself, thin, in the middle */
	.track::before {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		top: 1.15rem;
		height: 0.3rem;
		border-radius: 999px;
		background: var(--border);
	}
	.mark {
		position: absolute;
		top: 1rem;
		width: 1px;
		height: 0.6rem;
		background: var(--muted);
		opacity: 0.6;
	}
	.num {
		position: absolute;
		top: 0.7rem;
		left: 0;
		transform: translateX(-50%);
		font-size: 0.65rem;
		color: var(--muted);
		white-space: nowrap;
	}
	.loop {
		position: absolute;
		top: 0.85rem;
		height: 0.9rem;
		background: var(--accent-soft);
		border: 1px solid var(--accent);
		border-radius: 0.25rem;
		pointer-events: none;
	}
	.handle {
		position: absolute;
		top: 0.35rem;
		width: 1.5rem;
		height: 1.9rem;
		min-height: 0;
		padding: 0;
		transform: translateX(-50%);
		border: none;
		background: none;
		cursor: ew-resize;
		z-index: 1;
	}
	/* (a small grip drawn inside the bigger touch area) */
	.handle::before {
		content: '';
		position: absolute;
		left: 50%;
		top: 0.2rem;
		bottom: 0.2rem;
		width: 0.45rem;
		transform: translateX(-50%);
		border-radius: 0.2rem;
		background: var(--accent);
	}
	.head {
		position: absolute;
		top: 0.5rem;
		width: 2px;
		height: 1.6rem;
		transform: translateX(-1px);
		background: var(--text);
		pointer-events: none;
		z-index: 2;
	}
</style>
