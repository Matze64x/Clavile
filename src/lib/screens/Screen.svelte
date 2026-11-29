<!--
	A screen that fits the viewport without scrolling the page (a drill round, a lesson): a bar on
	top and the body filling the rest, with the piano at the bottom where thumbs reach it. Below a
	minimum height (a phone held sideways) the page scrolls after all.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let { top, children }: { top: Snippet; children: Snippet } = $props();
</script>

<div class="screen">
	<div class="top">{@render top()}</div>
	<div class="body">{@render children()}</div>
</div>

<style>
	.screen {
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		display: flex;
		flex-direction: column;
		height: calc(100dvh - var(--header-height, 4rem) - max(1rem, env(safe-area-inset-bottom)));
		min-height: 28rem;
		padding: 0.5rem max(0.75rem, env(safe-area-inset-left)) 0;
		max-width: 44rem;
		margin: 0 auto;
	}
	.top {
		flex: none;
		margin-bottom: 0.5rem;
	}
	.body {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}
</style>
