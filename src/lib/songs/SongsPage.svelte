<!--
	The songs: each one to play along with (the main action, also on a phone) or to edit (the note
	editor, made for a computer), a new one, and one from a MIDI file. Without songs, an example to try things out.
-->
<script lang="ts">
	import { EmptyState } from 'keel/ui';
	import type { Song } from '../../core';
	import { measureCount } from '../../songs/song';
	import PlayIcon from '../ui/PlayIcon.svelte';
	import { songTitle } from './display';

	let { songs, busy, onplay, onedit, onnew, onexample, onimport }: { songs: readonly Song[]; busy: boolean; onplay: (song: Song) => void; onedit: (song: Song) => void; onnew: () => void; onexample: () => void; onimport: () => void } = $props();

	// the latest edited first: the song being learned is on top
	const sorted = $derived([...songs].sort((a, b) => b.edited - a.edited));
</script>

<div class="page">
	<div class="head">
		<h2>Songs</h2>
		<div class="actions">
			<button disabled={busy} onclick={onimport}>Import MIDI…</button>
			<button class="primary" disabled={busy} onclick={onnew}>New song</button>
		</div>
	</div>
	{#if !songs.length}
		<div class="empty">
			<EmptyState text="No songs yet. Write one down in the note editor, then play along with it at your own speed." action="Add an example song" onaction={busy ? undefined : onexample} />
			<p class="muted">The editor is easiest on a computer; playing along works on the phone too. Songs sync to your other devices. A song from another program can come in as a MIDI file (Import MIDI).</p>
		</div>
	{:else}
		<ul class="songs">
			{#each sorted as song (song.id)}
				<li>
					<button class="play" aria-label={`Play along with ${songTitle(song)}`} onclick={() => onplay(song)}>
						<span class="icon"><PlayIcon /></span>
						<span class="text">
							<b>{songTitle(song)}</b>
							<span class="muted">{song.meter.top}/{song.meter.bottom} · ♩ = {song.tempo} · {measureCount(song.notes, song.meter)} {measureCount(song.notes, song.meter) === 1 ? 'measure' : 'measures'} · {song.notes.length} {song.notes.length === 1 ? 'note' : 'notes'}</span>
						</span>
					</button>
					<button class="edit" aria-label={`Edit ${songTitle(song)}`} onclick={() => onedit(song)}>Edit</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.page {
		max-width: 44rem;
		margin: 0 auto;
		padding: 1rem max(1rem, env(safe-area-inset-left)) 2rem;
		display: grid;
		gap: 1rem;
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		min-height: var(--tap);
	}
	.actions {
		display: flex;
		gap: 0.5rem;
	}
	h2 {
		margin: 0;
		font-size: 1.3rem;
	}
	.empty {
		display: grid;
		gap: 0.75rem;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.75rem;
		padding: 1rem;
	}
	.empty > p {
		margin: 0 0 0.5rem;
		text-align: center;
	}
	.songs {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.6rem;
	}
	li {
		display: flex;
		align-items: stretch;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.75rem;
		overflow: hidden;
	}
	li button {
		border: none;
		border-radius: 0;
		background: none;
		color: inherit;
	}
	.play {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 0.8rem;
		text-align: left;
		padding: 0.7rem 1rem;
	}
	.icon {
		flex: none;
		width: 2.4rem;
		height: 2.4rem;
		border-radius: 50%;
		background: var(--accent);
		color: var(--surface);
		display: grid;
		place-items: center;
	}
	.icon :global(svg) {
		width: 1.1rem;
		height: 1.1rem;
	}
	.text {
		display: grid;
		gap: 0.15rem;
		min-width: 0;
	}
	.text b {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.text .muted {
		font-size: 0.85rem;
	}
	.edit {
		flex: none;
		border-left: 1px solid var(--border) !important;
		padding: 0 1rem;
		color: var(--accent) !important;
	}
	@media (hover: hover) {
		.play:hover,
		.edit:hover {
			background: var(--accent-soft);
		}
	}
</style>
