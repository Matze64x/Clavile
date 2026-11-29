<!--
	The panel a finished round shows: the points, an optional line (how many were right at the
	first try), and Play again (the same questions as a new round, worth its points again), Menu
	and New round.
-->
<script lang="ts">
	import { plural } from '../display';

	let {
		points,
		detail = null,
		starting,
		onagain,
		onexit,
		onnew,
	}: {
		points: number;
		detail?: string | null;
		starting: boolean;
		onagain: () => void;
		onexit: () => void;
		onnew: () => void;
	} = $props();
</script>

<section class="solved" aria-live="polite">
	<h3>Done!</h3>
	<p class="points">+{plural(points, 'point')}</p>
	{#if detail}<p class="muted">{detail}</p>{/if}
	<div class="buttons">
		<button disabled={starting} onclick={onagain}>Play again</button>
		<span class="spacer"></span>
		<button onclick={onexit}>Menu</button>
		<button class="primary" disabled={starting} onclick={onnew}>{starting ? 'Making…' : 'New round'}</button>
	</div>
</section>

<style>
	.solved {
		border: 1px solid var(--positive);
		border-radius: 0.75rem;
		padding: 0.75rem 1rem;
	}
	h3 {
		margin: 0;
		color: var(--positive);
	}
	p {
		margin: 0.25rem 0 0;
	}
	.points {
		font-size: 1.6rem;
		font-weight: 700;
		color: var(--accent);
	}
	.buttons {
		display: flex;
		gap: 0.5rem;
		margin-top: 1rem;
	}
	.spacer {
		flex: 1;
	}
</style>
