<!--
	A practice round: its questions one after another. Each answer is saved at once (a sign per
	question in the progress), so leaving and coming back continues where it stopped; the
	explanation stays until Next. A finished round shows its points and how many were right at the
	first try.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { pointsOf, settingsOf, updateGame, type Game, type GameChanges } from '../../core';
	import { gameInfo, LABELS_SETTING, MISTAKES_SETTING } from '../../games/catalog';
	import { isComplete, parseRound, rightFirstTime } from '../../games/quiz';
	import type { KeyLabels } from '../../games/topic';
	import { attempt } from '../attempt';
	import { levelText } from '../display';
	import { notices } from '../notices.svelte';
	import PageBar from '../ui/PageBar.svelte';
	import SolvedPanel from '../ui/SolvedPanel.svelte';
	import type { Workspace } from '../workspace.svelte';
	import Question from './Question.svelte';
	import Screen from './Screen.svelte';

	let {
		workspace,
		game,
		starting,
		onexit,
		onnew,
		onagain,
	}: {
		workspace: Workspace;
		game: Game;
		starting: boolean;
		onexit: () => void;
		onnew: () => void;
		onagain: () => void;
	} = $props();

	// a round's questions never change; the view is recreated for another round (keyed in App)
	const initial = untrack(() => game);
	const round = parseRound(initial.puzzle)!;
	const info = gameInfo(initial.kind);
	const values = $derived(settingsOf(workspace.data, initial.kind));
	const labels = $derived(values[LABELS_SETTING] as KeyLabels);
	const mistakes = $derived(values[MISTAKES_SETTING] === 'show' ? 'show' : 'retry');

	let progress = $state(initial.progress);
	/** The question shown: the next one to answer, or the one just answered until Next */
	let shown = $state(initial.progress.length);
	let hints = $state(initial.hints);
	let saving = $state(0);
	const complete = $derived(isComplete(progress, round) && shown >= round.questions.length);

	// progress from elsewhere (a sync, another tab): taken over when none of this view's saves is pending
	$effect(() => {
		const stored = game.progress;
		const storedHints = game.hints;
		untrack(() => {
			hints = Math.max(hints, storedHints);
			if (saving > 0 || stored.length <= progress.length) return;
			progress = stored;
			shown = stored.length;
		});
	});

	function save(changes: Omit<GameChanges, 'finished'>, finish = false) {
		const id = game.id;
		saving++;
		void attempt(
			(text) => notices.error(text),
			() => workspace.edit('Practice', (d, t) => (d.games.some((g) => g.id === id) ? updateGame(d, id, finish ? { ...changes, finished: t } : changes, t) : d), { undoable: false }),
		).finally(() => saving--);
	}

	function answered(firstTry: boolean) {
		if (progress.length !== shown) return;
		progress += firstTry ? '+' : '-';
		save({ progress }, isComplete(progress, round));
	}

	function hint() {
		hints++;
		save({ hints });
	}

	function nextQuestion() {
		shown = progress.length;
	}
</script>

<Screen>
	{#snippet top()}
		<PageBar backLabel="Back to the menu" onback={onexit}>
			{#snippet title()}<strong>{info.name}</strong> <span class="muted">{levelText(game.level)}</span>{/snippet}
			{#if !complete}<span class="muted count">{Math.min(shown + 1, round.questions.length)} / {round.questions.length}</span>{/if}
		</PageBar>
		<div class="dots" aria-hidden="true">
			{#each round.questions as _, i (i)}
				<span class="dot" class:right={progress[i] === '+'} class:missed={progress[i] === '-'} class:current={i === shown && !complete}></span>
			{/each}
		</div>
	{/snippet}
	{#if complete}
		<div class="solved">
			<SolvedPanel points={pointsOf(game)} detail={`${rightFirstTime(progress)} of ${round.questions.length} right at the first try`} {starting} {onagain} {onexit} {onnew} />
		</div>
	{:else}
		{#key shown}
			<Question question={round.questions[shown]!} {labels} {mistakes} onanswered={answered} onhint={hint}>
				{#snippet next()}
					<button class="primary" onclick={nextQuestion}>{shown + 1 < round.questions.length ? 'Next' : 'Finish'}</button>
				{/snippet}
			</Question>
		{/key}
	{/if}
</Screen>

<style>
	.count {
		font-variant-numeric: tabular-nums;
	}
	.dots {
		display: flex;
		gap: 0.3rem;
		justify-content: center;
		margin-top: 0.25rem;
	}
	.dot {
		width: 0.55rem;
		height: 0.55rem;
		border-radius: 50%;
		background: var(--border);
	}
	.dot.right {
		background: var(--positive);
	}
	.dot.missed {
		background: var(--key-mark);
	}
	.dot.current {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
	}
	.solved {
		margin-block: auto;
	}
</style>
