<!--
	Per color of a song: whether the app plays it and whether it's shown. The play screen's options
	and the editor's Colors dialog both use it, with the same per-song settings (`play-prefs.ts`).
-->
<script lang="ts">
	import { NOTE_COLORS, noteColor } from './colors';

	let {
		colors,
		muted,
		hidden,
		onmuted,
		onhidden,
	}: {
		/** The colors the song uses */
		colors: readonly number[];
		/** Colors the app doesn't play */
		muted: ReadonlySet<number>;
		/** Colors not shown */
		hidden: ReadonlySet<number>;
		onmuted: (muted: Set<number>) => void;
		onhidden: (hidden: Set<number>) => void;
	} = $props();

	function toggled(set: ReadonlySet<number>, color: number): Set<number> {
		const next = new Set(set);
		if (!next.delete(color)) next.add(color);
		return next;
	}
</script>

<p class="muted note">Leave a color to yourself: the app shows it but doesn't play it. Or hide it altogether.</p>
<table class="colors">
	<thead><tr><th></th><th>App plays it</th><th>Shown</th></tr></thead>
	<tbody>
		{#each colors as color (color)}
			<tr>
				<th scope="row"><span class="swatch" style:background={noteColor(color)}></span>{NOTE_COLORS[color]?.name}</th>
				<td><input type="checkbox" role="switch" aria-label={`The app plays ${NOTE_COLORS[color]?.name}`} checked={!muted.has(color)} onchange={() => onmuted(toggled(muted, color))} /></td>
				<td><input type="checkbox" role="switch" aria-label={`${NOTE_COLORS[color]?.name} shown`} checked={!hidden.has(color)} onchange={() => onhidden(toggled(hidden, color))} /></td>
			</tr>
		{/each}
	</tbody>
</table>

<style>
	.note {
		margin: 0;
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
</style>
