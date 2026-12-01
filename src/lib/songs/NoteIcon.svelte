<!-- A note value's symbol (whole to sixteenth), drawn in the text color -->
<script lang="ts">
	let { value }: { value: 'Whole' | 'Half' | 'Quarter' | 'Eighth' | 'Sixteenth' } = $props();
	const filled = $derived(value !== 'Whole' && value !== 'Half');
	const flags = $derived(value === 'Eighth' ? 1 : value === 'Sixteenth' ? 2 : 0);
</script>

<svg viewBox="0 0 24 24" aria-hidden="true" class="note-icon">
	<ellipse cx={value === 'Whole' ? 12 : 9.5} cy="18" rx={value === 'Whole' ? 5 : 4.2} ry="3.1" transform={`rotate(-20 ${value === 'Whole' ? 12 : 9.5} 18)`} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.6" />
	{#if value !== 'Whole'}<path d="M13.3 17V3" stroke="currentColor" stroke-width="1.6" fill="none" />{/if}
	{#each { length: flags } as _, i (i)}<path d={`M13.3 ${3 + i * 4.5}c1 3 5 3.5 4.5 8`} stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" />{/each}
</svg>

<style>
	.note-icon {
		width: 1.35rem;
		height: 1.35rem;
	}
</style>
