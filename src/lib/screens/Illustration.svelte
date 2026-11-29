<!--
	What a question or lesson page shows above the piano: a staff or a rhythm, and "Hear it" when it
	has a sound (played once when it first appears, unless `autoplay` is off).
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { Display } from '../../course/quiz';
	import { piano } from '../audio';
	import Rhythm from '../staff/Rhythm.svelte';
	import Staff from '../staff/Staff.svelte';

	let { display, autoplay = true }: { display: Display; autoplay?: boolean } = $props();

	function hear() {
		if (display.sound) piano.playSound(display.sound);
	}

	onMount(() => {
		if (autoplay) hear();
	});
</script>

{#if display.staff || display.rhythm || display.sound}
	<div class="illustration">
		{#if display.staff}<div class="drawing"><Staff view={display.staff} /></div>{/if}
		{#if display.rhythm}<div class="drawing"><Rhythm items={display.rhythm.items} time={display.rhythm.time ?? null} /></div>{/if}
		{#if display.sound}
			<button class="hear" onclick={hear}><span aria-hidden="true">♪</span> Hear it</button>
		{/if}
	</div>
{/if}

<style>
	.illustration {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5rem;
		min-height: 0;
	}
	.drawing {
		width: 100%;
		max-width: 24rem;
		min-height: 0;
		background: var(--surface);
		border-radius: 0.75rem;
		padding: 0.25rem 0.5rem;
		display: flex;
		justify-content: center;
	}
	.drawing :global(svg) {
		max-height: 9.5rem;
	}
	.hear {
		align-self: center;
	}
</style>
