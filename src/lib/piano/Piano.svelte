<!--
	A small touch piano: the keys from `low` to `high`, as wide as the space allows. A key sounds and
	reports itself the moment a finger (or the mouse) goes down, so several fingers can play a chord;
	keyboard users activate the focused key with Enter or Space. Keys can be marked: by the question
	(`mark`), chosen for a chord (`chosen`), or after an answer (`right`, `wrong`).
-->
<script lang="ts">
	import { isBlackKey, LETTERS, octaveOf, pianoKeyName, type Midi } from '../../music/notes';
	import type { KeyLabels } from '../../course/topic';
	import { piano } from '../audio';
	import { stopTouchDefaults } from 'keel/ui';

	export type KeyMark = 'mark' | 'chosen' | 'right' | 'wrong';

	let {
		low,
		high,
		marks = new Map(),
		labels = 'c',
		sound = true,
		tints = new Map(),
		onpress,
	}: {
		low: Midi;
		high: Midi;
		marks?: ReadonlyMap<Midi, KeyMark>;
		labels?: KeyLabels;
		/** Whether a key sounds when pressed */
		sound?: boolean;
		/** Keys lit in a color (a song's sounding notes) */
		tints?: ReadonlyMap<Midi, string>;
		onpress?: (key: Midi) => void;
	} = $props();

	// (the piano starts and ends on white keys)
	const first = $derived(isBlackKey(low) ? low - 1 : low);
	const last = $derived(isBlackKey(high) ? high + 1 : high);
	const keys = $derived(Array.from({ length: last - first + 1 }, (_, i) => first + i));
	const whites = $derived(keys.filter((k) => !isBlackKey(k)));
	const blacks = $derived(keys.filter(isBlackKey));

	/** Keys held down right now (by pointer id), for the pressed look */
	let down = $state<Record<number, Midi>>({});
	const pressed = $derived(new Set(Object.values(down)));

	function press(key: Midi) {
		if (sound) piano.play([key]);
		onpress?.(key);
	}

	function onpointerdown(e: PointerEvent, key: Midi) {
		if (e.pointerType === 'mouse' && e.button !== 0) return;
		e.preventDefault();
		down = { ...down, [e.pointerId]: key };
		press(key);
	}

	function release(e: PointerEvent) {
		if (!(e.pointerId in down)) return;
		const { [e.pointerId]: _, ...rest } = down;
		down = rest;
	}

	/** Enter or Space on a focused key (a click without a pointer press: `detail` 0) */
	function onclick(e: MouseEvent, key: Midi) {
		if (e.detail === 0) press(key);
	}

	function label(key: Midi): string | null {
		const letter = LETTERS[[0, 2, 4, 5, 7, 9, 11].indexOf(((key % 12) + 12) % 12)];
		if (letter === 'C' && labels !== 'none') return `C${octaveOf(key)}`;
		return labels === 'all' ? (letter ?? null) : null;
	}

	/** Where a black key sits: centered on the line between the white keys around it */
	function blackLeft(key: Midi): number {
		const before = whites.filter((w) => w < key).length;
		return (before / whites.length) * 100;
	}
</script>

<div class="piano" style:--whites={whites.length} {@attach stopTouchDefaults} onpointerup={release} onpointercancel={release} role="group" aria-label="Piano">
	<div class="keys">
		{#each whites as key (key)}
			{@const text = label(key)}
			<button
				class="white {marks.get(key) ?? ''}"
				class:down={pressed.has(key)}
				class:tinted={tints.has(key)}
				style:--tint={tints.get(key)}
				aria-label={`${pianoKeyName(key)}${octaveOf(key)}`}
				onpointerdown={(e) => onpointerdown(e, key)}
				onclick={(e) => onclick(e, key)}
			>
				{#if text}<span class="label">{text}</span>{/if}
			</button>
		{/each}
		{#each blacks as key (key)}
			<button
				class="black {marks.get(key) ?? ''}"
				class:down={pressed.has(key)}
				class:tinted={tints.has(key)}
				style:--tint={tints.get(key)}
				style:left={`${blackLeft(key)}%`}
				aria-label={`${pianoKeyName(key)}${octaveOf(key)}`}
				onpointerdown={(e) => onpointerdown(e, key)}
				onclick={(e) => onclick(e, key)}
			></button>
		{/each}
	</div>
</div>

<style>
	.piano {
		container-type: inline-size;
		width: 100%;
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
	}
	.keys {
		position: relative;
		display: flex;
		/* keys about 4.6 times as tall as wide, but never taller than a phone can spare */
		height: min(11rem, 100cqw / var(--whites) * 4.6);
	}
	/* a phone held sideways: wide keys, so shorter ones (the question needs the height) */
	@media (orientation: landscape) and (max-height: 32rem) {
		.keys {
			height: min(36dvh, 100cqw / var(--whites) * 4.6);
		}
	}
	button {
		min-height: 0;
		padding: 0;
		border-radius: 0 0 0.3rem 0.3rem;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
	}
	.white {
		flex: 1 1 0;
		min-width: 0;
		background: var(--key-white);
		border: 1px solid var(--key-edge);
		margin-left: -1px;
		display: flex;
		align-items: flex-end;
		justify-content: center;
		padding-bottom: 0.3rem;
	}
	.white:first-child {
		margin-left: 0;
	}
	.black {
		position: absolute;
		top: 0;
		width: calc(100% / var(--whites) * 0.6);
		height: 62%;
		transform: translateX(-50%);
		background: var(--key-black);
		border: 1px solid var(--key-black);
		z-index: 1;
	}
	.white.down {
		background: var(--key-white-down);
	}
	.black.down {
		background: var(--key-black-down);
	}
	/* marks: a colored key face, so they read on white and black keys alike */
	.white.mark,
	.black.mark {
		background: var(--key-mark);
		border-color: var(--key-mark);
	}
	.white.chosen,
	.black.chosen {
		background: var(--key-chosen);
		border-color: var(--key-chosen);
	}
	.white.right,
	.black.right {
		background: var(--key-right);
		border-color: var(--key-right);
	}
	.white.wrong,
	.black.wrong {
		background: var(--key-wrong);
		border-color: var(--key-wrong);
	}
	.white.tinted,
	.black.tinted {
		background: var(--tint);
		border-color: var(--tint);
	}
	.label {
		font-size: clamp(0.55rem, 100cqw / var(--whites) * 0.36, 0.8rem);
		color: var(--key-label);
		pointer-events: none;
		line-height: 1;
	}
	.mark .label,
	.chosen .label,
	.right .label,
	.wrong .label {
		color: #121110;
	}
</style>
