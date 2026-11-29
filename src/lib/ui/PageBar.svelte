<!-- A page's top bar: ‹ back, the title, and whatever the page adds on the right. -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let { title, backLabel, onback, children }: { title: Snippet | string; backLabel: string; onback: () => void; children?: Snippet } = $props();
</script>

<div class="bar">
	<button class="back" aria-label={backLabel} title={backLabel} onclick={onback}>‹</button>
	<div class="title">
		{#if typeof title === 'string'}<h2>{title}</h2>{:else}{@render title()}{/if}
	</div>
	{@render children?.()}
</div>

<style>
	.bar {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: var(--tap);
	}
	.back {
		border: none;
		background: none;
		font-size: 1.8rem;
		line-height: 1;
		padding: 0 0.4rem;
		min-width: var(--tap);
		min-height: var(--tap);
		color: var(--text);
	}
	.title {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
	}
	h2 {
		margin: 0;
		font-size: 1.2rem;
	}
</style>
