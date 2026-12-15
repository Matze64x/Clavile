<!--
	A practice round: its questions one after another. Each answer is saved at once (a sign per
	question in the progress), so leaving and coming back continues where it stopped; the
	explanation stays until Next, after a mistake or a hint (right at the first try, the next question
	follows by itself). Each prompt's ⓘ explains its level's questions in full. A finished round shows its points and how many were right at the
	first try.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { hasPassed, levelRecord, pointsOf, settingsOf, updateRound, type Round, type RoundChanges } from '../../core';
	import { isTeachingTopic, lessonDef, lessonForLevel, topicInfo, LABELS_SETTING, MISTAKES_SETTING } from '../../course/catalog';
	import { PASS_MARK } from '../../course/plan';
	import { isComplete, parseQuestions, rightFirstTime } from '../../course/quiz';
	import type { KeyLabels } from '../../course/topic';
	import { attempt, notices, PageBar } from 'keel/ui';
	import { levelText } from '../display';
	import RoundDonePanel from '../ui/RoundDonePanel.svelte';
	import type { Workspace } from '../workspace.svelte';
	import Question from './Question.svelte';
	import Screen from './Screen.svelte';

	let {
		workspace,
		round,
		starting,
		onexit,
		onnew,
		onagain,
		oncourse,
		onlesson,
	}: {
		workspace: Workspace;
		round: Round;
		starting: boolean;
		onexit: () => void;
		onnew: () => void;
		onagain: () => void;
		/** On to the course's first step not done yet: offered once this level is passed (null: the course is done) */
		oncourse: (() => void) | null;
		/** Opens one of the round's topic's lessons (after a round below the pass mark: the one teaching its level) */
		onlesson: (lesson: string) => void;
	} = $props();

	// a round's questions never change; the view is recreated for another round (keyed in App)
	const initial = untrack(() => round);
	const questions = parseQuestions(initial.questions)!;
	const info = topicInfo(initial.kind);
	const review = initial.kind === 'review';
	/** Whose settings apply: the round's topic; in a review, the shown question's */
	const settingsKind = $derived.by(() => {
		const source = review ? questions[Math.min(shown, questions.length - 1)]?.source : undefined;
		return source && isTeachingTopic(source.kind) ? source.kind : initial.kind;
	});
	const values = $derived(settingsOf(workspace.data, settingsKind));
	const labels = $derived(values[LABELS_SETTING] as KeyLabels);
	const mistakes = $derived(values[MISTAKES_SETTING] === 'show' ? 'show' : 'retry');

	/** This level was passed in an earlier round (so the course can go on whatever this one scores) */
	const passedBefore = untrack(() => hasPassed(workspace.data, initial.kind, initial.level));
	/** Play again: the same questions as an earlier round (it doesn't count for passing the level) */
	const replay = untrack(() => workspace.data.rounds.some((r) => r.id !== initial.id && r.questions === initial.questions && r.started <= initial.started));

	/** The next level up, once the last two rounds here passed (shown when this one is done) */
	const readyFor = $derived.by(() => {
		const higher = info.levels[info.levels.indexOf(initial.level) + 1];
		return higher !== undefined && initial.kind !== 'review' && levelRecord(workspace.data, initial.kind, initial.level).ready ? higher : null;
	});

	let progress = $state(initial.progress);
	/** The question shown: the next one to answer, or the one just answered until Next */
	let shown = $state(initial.progress.length);
	let hints = $state(initial.hints);
	let saving = $state(0);
	const complete = $derived(isComplete(progress, questions) && shown >= questions.length);

	// progress from elsewhere (a sync, another tab): taken over when none of this view's saves is pending
	$effect(() => {
		const stored = round.progress;
		const storedHints = round.hints;
		untrack(() => {
			hints = Math.max(hints, storedHints);
			if (saving > 0 || stored.length <= progress.length) return;
			progress = stored;
			shown = stored.length;
		});
	});

	function save(changes: Omit<RoundChanges, 'finished'>, finish = false) {
		const id = round.id;
		saving++;
		void attempt(
			(text) => notices.error(text),
			() => workspace.edit('Practice', (d, t) => (d.rounds.some((g) => g.id === id) ? updateRound(d, id, finish ? { ...changes, finished: t } : changes, t) : d), { undoable: false }),
		).finally(() => saving--);
	}

	function answered(firstTry: boolean) {
		if (progress.length !== shown) return;
		progress += firstTry ? '+' : '-';
		save({ progress }, isComplete(progress, questions));
	}

	function hint() {
		hints++;
		save({ hints });
	}

	/** How the shown question's level is answered, in full (its ⓘ): the round's level, in a review the question's own */
	const how = $derived.by(() => {
		const source = review ? questions[shown]?.source : { kind: initial.kind, level: initial.level };
		if (!source || !isTeachingTopic(source.kind)) return undefined;
		const topic = topicInfo(source.kind);
		return topic.levelHows[topic.levels.indexOf(source.level)] || undefined;
	});

	/** In a review: the topic the shown question comes from */
	const sourceName = $derived(review && settingsKind !== 'review' ? topicInfo(settingsKind).name : null);

	/** What a finished round's score means for its level (a review has none) */
	function outcome(right: number): string {
		if (review) return '.';
		if (replay) return '. (Played again: a new round counts for the level.)';
		if (right < PASS_MARK) return ` (${PASS_MARK} pass the level).`;
		return `: level passed.${readyFor !== null ? ` Two in a row: ready for ${levelText(readyFor)}.` : ''}`;
	}

	function nextQuestion() {
		shown = progress.length;
	}
</script>

<Screen>
	{#snippet top()}
		<PageBar backLabel="Back to the menu" onback={onexit}>
			{#snippet title()}<strong>{info.name}</strong> <span class="muted">{sourceName ?? levelText(round.level)}</span>{/snippet}
			{#if !complete}<span class="muted count">{Math.min(shown + 1, questions.length)} / {questions.length}</span>{/if}
		</PageBar>
		<div class="dots" aria-hidden="true">
			{#each questions as _, i (i)}
				<span class="dot" class:right={progress[i] === '+'} class:missed={progress[i] === '-'} class:current={i === shown && !complete}></span>
			{/each}
		</div>
	{/snippet}
	{#if complete}
		{@const right = rightFirstTime(progress)}
		<div class="solved">
			<RoundDonePanel
				points={pointsOf(round)}
				detail={`${right} of ${questions.length} right at the first try${outcome(right)}`}
				{starting}
				{onagain}
				{onexit}
				{onnew}
				oncourse={review || passedBefore || (right >= PASS_MARK && !replay) ? oncourse : null}
			/>
			{#if right < questions.length}
				{@const missed = questions.filter((_, i) => progress[i] === '-')}
				<section class="missed-list" aria-label="Missed at the first try">
					<h4>Missed at the first try</h4>
					<ul>
						{#each missed as q, i (i)}
							<li><strong>{q.prompt}</strong> <span class="muted">{q.explain}</span></li>
						{/each}
					</ul>
					{#if !review && right < PASS_MARK}
						{@const lesson = lessonForLevel(initial.kind, initial.level)}
						<button class="link" onclick={() => onlesson(lesson)}>Revisit the lesson “{lessonDef(initial.kind, lesson)!.title}” ›</button>
					{/if}
				</section>
			{/if}
		</div>
	{:else}
		{#key shown}
			<Question question={questions[shown]!} {labels} {mistakes} {how} onanswered={answered} onright={nextQuestion} onhint={hint}>
				{#snippet next()}
					<button class="primary" onclick={nextQuestion}>{shown + 1 < questions.length ? 'Next' : 'Finish'}</button>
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
	/* (a phone held sideways: the height goes to the question; "3 / 10" stays) */
	@media (orientation: landscape) and (max-height: 32rem) {
		.dots {
			display: none;
		}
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
		min-height: 0;
		overflow-y: auto;
	}
	.missed-list {
		margin-top: 1rem;
	}
	.missed-list h4 {
		margin: 0 0 0.4rem;
		font-size: 0.95rem;
	}
	.missed-list ul {
		margin: 0;
		padding-left: 1.1rem;
		display: grid;
		gap: 0.35rem;
		font-size: 0.9rem;
	}
	.missed-list .link {
		border: none;
		background: none;
		color: var(--accent);
		font-weight: 600;
		padding: 0;
		min-height: var(--tap);
		margin-top: 0.4rem;
	}
</style>
