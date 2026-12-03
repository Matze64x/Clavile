<!--
	Playing along with a song: the notes fall onto the piano and sound as they land, at the speed
	picked, from where the timeline says, a loop of measures over and over if wanted, after a
	count-in. The player plays on their own piano (the app can't hear it): colors can be left to them
	(not played) or hidden. Made for the phone first: big buttons, the piano at the bottom.
-->
<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { Modal, shortcuts } from 'keel/ui';
	import type { Song } from '../../core';
	import { keyRange, measureCount, measureTicks } from '../../songs/song';
	import Piano from '../piano/Piano.svelte';
	import PageBar from '../ui/PageBar.svelte';
	import PlayIcon from '../ui/PlayIcon.svelte';
	import GearIcon from '../ui/GearIcon.svelte';
	import FallingNotes from './FallingNotes.svelte';
	import Timeline from './Timeline.svelte';
	import { NOTE_COLORS, noteColor } from './colors';
	import { songTitle } from './display';
	import { keyLayout, shownRange } from './keys';
	import { loadPrefs, savePrefs } from './play-prefs';
	import { MAX_SPEED, MIN_SPEED, positionText, SongPlayer } from './player.svelte';

	let { song, onexit, onedit }: { song: Song; onexit: () => void; onedit: () => void } = $props();

	// (made once per song: App keys this screen by the song's id)
	const player = new SongPlayer(untrack(() => song));
	const prefs = loadPrefs(untrack(() => song.id));
	player.speed = prefs.speed;
	player.loop = prefs.loop;
	player.countIn = prefs.countIn;
	player.metronome = prefs.metronome;
	player.speedUp = prefs.speedUp;
	player.muted = new Set(prefs.muted);
	let hidden = $state.raw<ReadonlySet<number>>(new Set(prefs.hidden));
	let optionsOpen = $state(false);

	// an edit synced in while playing: from now on the new notes
	$effect(() => player.setSong(song));
	onDestroy(() => player.destroy());

	$effect(() => {
		savePrefs(song.id, { speed: player.speed, loop: player.loop, countIn: player.countIn, metronome: player.metronome, speedUp: player.speedUp, muted: [...player.muted], hidden: [...hidden] });
	});

	// (the screen turned off or another app: stop, as a music app does)
	$effect(() => {
		const onHide = () => document.hidden && player.pause();
		document.addEventListener('visibilitychange', onHide);
		return () => document.removeEventListener('visibilitychange', onHide);
	});

	const measure = $derived(measureTicks(song.meter));
	const measures = $derived(measureCount(song.notes, song.meter));
	const end = $derived(measures * measure);
	const range = $derived(shownRange(keyRange(song.notes)));
	const layout = $derived(keyLayout(range.low, range.high));
	const shownNotes = $derived(hidden.size ? song.notes.filter((n) => !hidden.has(n.color)) : song.notes);
	const usedColors = $derived([...new Set(song.notes.map((n) => n.color))].sort((a, b) => a - b));
	const tints = $derived(new Map([...player.sounding].filter(([, c]) => !hidden.has(c)).map(([k, c]) => [k, noteColor(c)])));

	/** The loop: on at the measure played now, 4 measures long (the whole song if shorter) */
	function toggleLoop() {
		if (player.loop) return player.setLoop(null);
		const from = Math.min(Math.floor(Math.max(0, player.tick) / measure), Math.max(0, measures - 4));
		player.setLoop({ from: from * measure, to: Math.min(measures, from + 4) * measure });
	}

	function restart() {
		player.seek(player.loop ? player.loop.from : 0);
	}

	function step(measuresBy: number) {
		const current = Math.floor(Math.max(0, player.tick) / measure);
		player.seek(Math.max(0, Math.min(measures - 1, current + measuresBy)) * measure);
	}

	function toggleColor(set: ReadonlySet<number>, color: number): Set<number> {
		const next = new Set(set);
		if (!next.delete(color)) next.add(color);
		return next;
	}

	$effect(() =>
		shortcuts.add([
			{ keys: [' ', 'k'], description: 'Play or pause', group: 'Playing along', run: () => player.toggle() },
			{ keys: ['Home'], description: 'To the start (of the loop)', group: 'Playing along', run: restart },
			{ keys: ['ArrowLeft'], description: 'A measure back', group: 'Playing along', repeat: true, run: () => step(-1) },
			{ keys: ['ArrowRight'], description: 'A measure on', group: 'Playing along', repeat: true, run: () => step(1) },
			{ keys: ['l'], description: 'Loop on or off', group: 'Playing along', run: toggleLoop },
			{ keys: ['-'], description: 'Slower', group: 'Playing along', repeat: true, run: () => player.setSpeed(player.speed - 0.05) },
			{ keys: ['+', '='], description: 'Faster', group: 'Playing along', repeat: true, run: () => player.setSpeed(player.speed + 0.05) },
		]),
	);
</script>

<div class="play">
	<PageBar title={songTitle(song)} backLabel="Back to the songs" onback={onexit}>
		<button class="link" onclick={onedit}>Edit</button>
	</PageBar>

	<div class="controls">
		<button class="primary main" aria-label={player.playing ? 'Pause' : 'Play'} title={player.playing ? 'Pause' : 'Play'} onclick={() => player.toggle()}>
			{#if player.playing}<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4.5" width="4" height="15" rx="1" /><rect x="14" y="4.5" width="4" height="15" rx="1" /></svg>{:else}<PlayIcon />{/if}
		</button>
		<button class="square" aria-label="To the start" title="To the start" onclick={restart}>
			<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="2.5" height="14" rx="1" /><path d="M19 5.5v13a1 1 0 0 1-1.5.86L8.5 13a1.2 1.2 0 0 1 0-2l9-6.36A1 1 0 0 1 19 5.5z" /></svg>
		</button>
		<span class="position" aria-label="Measure and beat">{player.tick < 0 ? 'Count-in' : positionText(player.tick, song.meter)}</span>
		<div class="speed" role="group" aria-label="Speed">
			<button class="square" aria-label="Slower" onclick={() => player.setSpeed(player.speed - 0.05)} disabled={player.speed <= MIN_SPEED}>−</button>
			<button class="value" title="Back to 100 %" onclick={() => player.setSpeed(1)}>
				<b>{Math.round(player.speed * 100)} %</b>
				<span class="muted">♩ = {Math.round(song.tempo * player.speed)}</span>
			</button>
			<button class="square" aria-label="Faster" onclick={() => player.setSpeed(player.speed + 0.05)} disabled={player.speed >= MAX_SPEED}>+</button>
		</div>
		<button class="toggle" aria-pressed={player.loop !== null} onclick={toggleLoop}>Loop</button>
		<button class="square" aria-label="Options" title="Options" onclick={() => (optionsOpen = true)}><GearIcon /></button>
	</div>

	<Timeline {end} {measure} tick={player.tick} loop={player.loop} onseek={(t) => player.seek(t)} onloop={(l) => player.setLoop(l)} />

	<div class="stage">
		{#if !song.notes.length}
			<p class="empty muted">This song has no notes yet. <button class="link" onclick={onedit}>Add some in the editor ›</button></p>
		{/if}
		<FallingNotes notes={shownNotes} tick={player.tick} {layout} meter={song.meter} loop={player.loop} />
	</div>

	<Piano low={range.low} high={range.high} {tints} labels="c" />
</div>

{#if optionsOpen}
	<Modal title="Playing along" closeButton onclose={() => (optionsOpen = false)}>
		<div class="options">
			<label class="row"><span>Count in a measure before playing</span><input type="checkbox" role="switch" bind:checked={player.countIn} /></label>
			<label class="row"><span>Metronome</span><input type="checkbox" role="switch" bind:checked={player.metronome} /></label>
			<label class="row"><span>A little faster each time round the loop (5 %, up to 100 %)</span><input type="checkbox" role="switch" bind:checked={player.speedUp} /></label>
			{#if player.loop}
				{@const loop = player.loop}
				<div class="loop-row">
					<span>Loop</span>
					<span class="steppers">
						<span class="muted">from</span>
						<button class="square" aria-label="Loop starts a measure earlier" disabled={loop.from <= 0} onclick={() => player.setLoop({ from: loop.from - measure, to: loop.to })}>−</button>
						<b>{loop.from / measure + 1}</b>
						<button class="square" aria-label="Loop starts a measure later" disabled={loop.to - loop.from <= measure} onclick={() => player.setLoop({ from: loop.from + measure, to: loop.to })}>+</button>
					</span>
					<span class="steppers">
						<span class="muted">to</span>
						<button class="square" aria-label="Loop ends a measure earlier" disabled={loop.to - loop.from <= measure} onclick={() => player.setLoop({ from: loop.from, to: loop.to - measure })}>−</button>
						<b>{loop.to / measure}</b>
						<button class="square" aria-label="Loop ends a measure later" disabled={loop.to >= end} onclick={() => player.setLoop({ from: loop.from, to: loop.to + measure })}>+</button>
					</span>
				</div>
			{/if}
			{#if usedColors.length}
				<h3>Colors</h3>
				<p class="muted note">Leave a color to yourself: the app shows it but doesn't play it. Or hide it altogether.</p>
				<table class="colors">
					<thead><tr><th></th><th>App plays it</th><th>Shown</th></tr></thead>
					<tbody>
						{#each usedColors as color (color)}
							<tr>
								<th scope="row"><span class="swatch" style:background={noteColor(color)}></span>{NOTE_COLORS[color]?.name}</th>
								<td><input type="checkbox" role="switch" aria-label={`The app plays ${NOTE_COLORS[color]?.name}`} checked={!player.muted.has(color)} onchange={() => (player.muted = toggleColor(player.muted, color))} /></td>
								<td><input type="checkbox" role="switch" aria-label={`${NOTE_COLORS[color]?.name} shown`} checked={!hidden.has(color)} onchange={() => (hidden = toggleColor(hidden, color))} /></td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</div>
		<div class="buttons"><button class="primary" onclick={() => (optionsOpen = false)}>Done</button></div>
	</Modal>
{/if}

<style>
	.play {
		user-select: none;
		-webkit-user-select: none;
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		height: calc(100dvh - var(--header-height, 4rem) - max(1rem, env(safe-area-inset-bottom)));
		min-height: 26rem;
		max-width: 64rem;
		margin: 0 auto;
		padding: 0.5rem max(0.75rem, env(safe-area-inset-left)) 0;
	}
	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
	}
	.controls svg {
		width: 1.2rem;
		height: 1.2rem;
		fill: currentColor;
	}
	.main {
		width: 3.2rem;
		height: 3.2rem;
		border-radius: 50%;
		padding: 0;
		display: grid;
		place-items: center;
	}
	.main :global(svg) {
		width: 1.4rem;
		height: 1.4rem;
	}
	.square {
		min-width: var(--tap);
		padding: 0;
		display: grid;
		place-items: center;
		font-size: 1.2rem;
	}
	.square :global(svg) {
		width: 1.15rem;
		height: 1.15rem;
	}
	.position {
		min-width: 4.2rem;
		font-variant-numeric: tabular-nums;
		color: var(--muted);
		text-align: center;
	}
	.speed {
		display: flex;
		align-items: center;
		gap: 0.2rem;
		margin-left: auto;
	}
	.value {
		display: grid;
		line-height: 1.15;
		padding: 0.15rem 0.5rem;
		min-width: 4.6rem;
		border: none;
		background: none;
		color: inherit;
	}
	.value .muted {
		font-size: 0.75rem;
	}
	/* a phone: play, start, position, loop and options in a row, the speed below */
	@media (max-width: 34rem) {
		.speed {
			order: 1;
			width: 100%;
			margin-left: 0;
			justify-content: center;
		}
		.controls .toggle {
			margin-left: auto;
		}
	}
	.toggle[aria-pressed='true'] {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--accent-text);
	}
	.stage {
		position: relative;
		flex: 1;
		min-height: 6rem;
		border-radius: 0.5rem 0.5rem 0 0;
		background: var(--surface);
		overflow: hidden;
	}
	.empty {
		position: absolute;
		inset: 1rem;
		margin: 0;
		text-align: center;
	}
	.link {
		border: none;
		background: none;
		color: var(--accent);
		padding: 0 0.25rem;
		min-height: var(--tap);
	}
	.options {
		display: grid;
		gap: 0.75rem;
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}
	.loop-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1rem;
	}
	.loop-row > span:first-child {
		margin-right: auto;
	}
	.steppers {
		display: flex;
		align-items: center;
		gap: 0.3rem;
	}
	.steppers b {
		min-width: 1.6rem;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}
	h3 {
		margin: 0.5rem 0 0;
		font-size: 1rem;
	}
	.note {
		margin: -0.4rem 0 0;
		font-size: 0.85rem;
	}
	.colors {
		border-collapse: collapse;
	}
	.colors th,
	.colors td {
		padding: 0.3rem 0.5rem 0.3rem 0;
		text-align: left;
		font-weight: normal;
	}
	.colors thead th {
		font-size: 0.8rem;
		color: var(--muted);
	}
	.swatch {
		display: inline-block;
		width: 0.9rem;
		height: 0.9rem;
		border-radius: 0.2rem;
		margin-right: 0.5rem;
		vertical-align: -0.1rem;
	}
	.buttons {
		display: flex;
		justify-content: flex-end;
		margin-top: 1rem;
	}
</style>
