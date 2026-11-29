<!-- Line icons for the game's tools, sized by the surrounding button's CSS (shapes after Lucide, ISC license) -->
<script lang="ts">
	let { name }: { name: 'undo' | 'redo' | 'erase' | 'notes' | 'fill' | 'hint' | 'play' | 'square' | 'cross' | 'flag' | 'dig' } = $props();
</script>

<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
	{#if name === 'undo'}
		<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" />
	{:else if name === 'redo'}
		<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" />
	{:else if name === 'erase'}
		<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21" /><path d="M22 21H7" /><path d="m5 11 9 9" />
	{:else if name === 'square'}
		<rect x="5" y="5" width="14" height="14" rx="1.5" fill="currentColor" />
	{:else if name === 'cross'}
		<path d="M6 6l12 12" /><path d="M18 6L6 18" />
	{:else if name === 'flag'}
		<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" /><path d="M4 22v-7" />
	{:else if name === 'dig'}
		<path d="M2 22v-5l5-5 5 5-5 5z" /><path d="M9.5 14.5 16 8" /><path d="m17 2 5 5-.5.5a3.53 3.53 0 0 1-5 0 3.53 3.53 0 0 1 0-5L17 2" />
	{:else if name === 'play'}
		<path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z" fill="currentColor" />
	{:else if name === 'hint'}
		<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" /><path d="M9 18h6" /><path d="M10 22h4" />
	{:else if name === 'fill'}
		<path d="M3 21 14 10" /><path d="m12.5 8.5 3 3" /><path d="M18 2v4" /><path d="M16 4h4" /><path d="M20 10v3" /><path d="M18.5 11.5h3" /><path d="M9 3v2" /><path d="M8 4h2" />
	{:else}
		<path d="M21.17 6.81a1 1 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z" /><path d="m15 5 4 4" />
	{/if}
</svg>
