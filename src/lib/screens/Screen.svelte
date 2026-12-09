<!--
	A screen that fits the viewport without scrolling the page (a drill round, a lesson): a bar on
	top and the body filling the rest, with the piano at the bottom where thumbs reach it. Below a
	minimum height the page scrolls after all; a phone held sideways (landscape, at most 32rem tall:
	the same query in Question, LessonView and Piano) gets the width and a shorter piano instead.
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
	@media (orientation: landscape) and (max-height: 32rem) {
		.screen {
			min-height: 0;
			max-width: 60rem;
			/* (the app's main already keeps clear of a notch) */
			padding: 0.25rem 0.75rem 0;
		}
		.top {
			margin-bottom: 0.25rem;
		}
	}
	.body {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}
</style>
