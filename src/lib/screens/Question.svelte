<!--
	One question, answered on the piano or by choosing: checks each answer as it comes, marks right
	and wrong keys, offers a hint (the answer shown on the keys, with why), and reports once it's
	answered: right at the first try, or not (a mistake or a hint). Then it explains and waits for
	the parent's Next.

	The piano is shown for every question that needs it (and for choice questions as an instrument
	to try things on, unless the question has `noPiano`).
-->
<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import type { Midi } from '../../music/notes';
	import { answerKeys, expectedKey, isRightChord, isRightKey, pianoRange, sequenceState, type Question } from '../../course/quiz';
	import type { KeyLabels } from '../../course/topic';
	import { piano } from '../audio';
	import { formatText } from './text';
	import Illustration from './Illustration.svelte';
	import Piano, { type KeyMark } from '../piano/Piano.svelte';

	let {
		question,
		labels,
		mistakes = 'retry',
		answered: initiallyAnswered = false,
		onanswered,
		onhint,
		next,
		aside,
		intro,
	}: {
		question: Question;
		/** The topic's key labels (a question can override them) */
		labels: KeyLabels;
		/** After a wrong answer: try again, or show the answer at once */
		mistakes?: 'retry' | 'show';
		/** Start already answered (a lesson page visited before) */
		answered?: boolean;
		/** Called once, when the question is answered: right at the first try? */
		onanswered: (firstTry: boolean) => void;
		/** Called when a hint is shown */
		onhint?: () => void;
		/** Shown once answered: the parent's way on */
		next?: Snippet;
		/** Shown beside the hint while it isn't answered (e.g. a lesson's Back) */
		aside?: Snippet;
		/** Shown first (a lesson page's text); beside the answer area on a phone held sideways */
		intro?: Snippet;
	} = $props();

	const answer = $derived(question.answer);
	// (a question's view is recreated for another question: keyed by its parent)
	const revisited = untrack(() => initiallyAnswered);
	let done = $state(revisited);
	let failed = $state(false);
	let hinted = $state(false);
	/** Keys played so far (a sequence), or chosen (a chord) */
	let played = $state<Midi[]>([]);
	/** Choice options found wrong */
	let wrongOptions = $state<number[]>([]);
	/** The key just played wrong, shown red for a moment */
	let flash = $state<Midi | null>(null);
	/** The key that answered a one-key question (in the octave played) */
	let answeredWith = $state<Midi | null>(null);
	let flashTimer: ReturnType<typeof setTimeout> | null = null;
	let message = $state<string | null>(null);
	/** A mistake was made or a hint shown: no longer right at the first try */
	let failedOnce = $state(false);

	$effect(() => () => {
		if (flashTimer) clearTimeout(flashTimer);
	});

	const range = $derived(pianoRange(question));
	const shownAnswer = $derived(done || hinted);

	const marks = $derived.by(() => {
		const m = new Map<Midi, KeyMark>();
		for (const k of question.marks ?? []) m.set(k, 'mark');
		if (shownAnswer && answer.type !== 'choice') {
			// (what the player played when it was right, else the answer)
			const own = answer.type === 'key' ? (answeredWith === null ? [] : [answeredWith]) : played;
			const keys = done && !failed && own.length ? own : answerKeys(answer);
			for (const k of keys) m.set(k, done && !failed ? 'right' : 'mark');
		}
		if (!done && answer.type === 'chord') for (const k of played) m.set(k, 'chosen');
		if (!done && answer.type === 'keys') for (const k of played) m.set(k, 'right');
		if (flash !== null) m.set(flash, 'wrong');
		return m;
	});

	/** Answered: right (perhaps after mistakes or a hint), or given up on (`right` false: the answer is shown) */
	function finish(right: boolean) {
		if (done) return;
		done = true;
		failed = !right;
		message = null;
		onanswered(right && !failedOnce && !hinted);
	}

	function wrong(key: Midi | null, text: string) {
		if (key !== null) {
			flash = key;
			if (flashTimer) clearTimeout(flashTimer);
			flashTimer = setTimeout(() => {
				flash = null;
				flashTimer = null;
			}, 600);
		}
		if (mistakes === 'show') {
			finish(false);
			return;
		}
		message = text;
		failedOnce = true;
	}

	function onpress(key: Midi) {
		if (done) return;
		switch (answer.type) {
			case 'key':
				if (isRightKey(answer, key)) {
					answeredWith = key;
					finish(true);
				} else wrong(key, 'Not that one. Try again.');
				break;
			case 'keys': {
				// (a sequence started in another octave must still fit on the piano shown)
				if (!played.length && answer.anyOctave && sequenceState(answer, [key]) !== 'wrong') {
					const shift = key - answer.keys[0]!;
					if (answer.keys.some((k) => k + shift < range[0] || k + shift > range[1])) {
						message = `Right note, but start ${shift > 0 ? 'lower' : 'higher'}: the whole ${answer.keys.length}-note run has to fit on the keys.`;
						return;
					}
				}
				const next = [...played, key];
				const state = sequenceState(answer, next);
				if (state === 'wrong') {
					const expected = expectedKey(answer, played);
					wrong(key, played.length === 0 ? 'Start on the first note.' : `Not that one: the next note is ${expected !== null && expected > key ? 'higher' : 'lower'}.`);
					break;
				}
				played = next;
				if (state === 'done') finish(true);
				break;
			}
			case 'chord':
				played = played.includes(key) ? played.filter((k) => k !== key) : [...played, key];
				message = null;
				break;
			case 'choice':
				break;
		}
	}

	function check() {
		if (answer.type !== 'chord' || done) return;
		if (isRightChord(answer, played)) {
			piano.play(played, { together: true });
			finish(true);
		} else {
			const bassWrong = answer.bass !== null && played.length > 0 && isRightChord({ ...answer, bass: null }, played);
			wrong(null, played.length === 0 ? 'Tap the keys of the chord first.' : bassWrong ? 'The right notes, but the wrong one is lowest.' : 'Not quite: check each note.');
		}
	}

	function choose(i: number) {
		if (done || answer.type !== 'choice') return;
		if (i === answer.correct) finish(true);
		else {
			wrongOptions = [...wrongOptions, i];
			wrong(null, 'Not that one.');
		}
	}

	function hint() {
		if (done) return;
		hinted = true;
		failedOnce = true;
		onhint?.();
		if (answer.type !== 'choice') piano.play(answerKeys(answer), { together: answer.type === 'chord' });
	}

	const needsPiano = $derived(!question.noPiano);
</script>

<div class="question" class:has-piano={needsPiano} class:has-intro={!!intro}>
	{#if intro}<div class="intro">{@render intro()}</div>{/if}
	<div class="ask">
		<p class="prompt" class:brief={question.prompt.length <= 24}>{@html formatText(question.prompt)}</p>
		<Illustration display={question} />
	</div>

	<div class="side">
		<div class="feedback" aria-live="polite">
			{#if done}
				<p class:right={!failed} class="result">{failed ? 'The answer:' : revisited ? 'Answered.' : failedOnce || hinted ? 'That’s it.' : 'Right!'} <span class="why">{@html formatText(question.explain)}</span></p>
			{:else if hinted}
				<p class="hinted">{@html formatText(question.explain)}</p>
			{:else if message}
				<p class="wrong">{message}</p>
			{/if}
		</div>

		{#if answer.type === 'choice'}
			<div class="options" class:many={answer.options.length > 3} class:short={answer.options.every((o) => o.length <= 6)}>
				{#each answer.options as option, i (i)}
					<button
						class="option"
						class:correct={done && i === answer.correct}
						class:wrong={wrongOptions.includes(i)}
						disabled={!done && wrongOptions.includes(i)}
						onclick={() => choose(i)}>{option}</button
					>
				{/each}
			</div>
		{/if}

		<div class="actions">
			{#if !done}
				{@render aside?.()}
				<button class="hint" onclick={hint} disabled={hinted}>Hint</button>
				{#if answer.type === 'chord'}
					<button onclick={() => (played = [])} disabled={!played.length}>Clear</button>
					<button class="primary" onclick={check} disabled={!played.length}>Check</button>
				{:else if answer.type === 'keys' && played.length}
					<button onclick={() => (played = [])}>Start over</button>
				{/if}
			{:else}
				{@render next?.()}
			{/if}
		</div>
	</div>

	{#if needsPiano}
		<div class="keys">
			<Piano low={range[0]} high={range[1]} {marks} labels={question.labels ?? labels} {onpress} />
		</div>
	{/if}
</div>

<style>
	.question {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		min-height: 0;
		flex: 1;
	}
	.ask {
		flex: 1 1 auto;
		min-height: 0;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 0.6rem;
	}
	.intro {
		flex: 0 1 auto;
		max-height: 40%;
		min-height: 0;
		overflow-y: auto;
	}
	.side {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}
	.prompt {
		margin: 0;
		font-size: 1.15rem;
		font-weight: 600;
		text-align: center;
	}
	/* (a drill's prompt in symbols: "E ½ ↑", "C major: V7") */
	.prompt.brief {
		font-size: 1.6rem;
	}
	.feedback {
		min-height: 1.5rem;
	}
	.feedback p {
		margin: 0;
		text-align: center;
	}
	.result.right {
		color: var(--positive);
	}
	.result:not(.right) {
		font-weight: 600;
	}
	.why {
		color: var(--text);
		font-weight: 400;
	}
	.wrong {
		color: var(--negative);
	}
	.hinted {
		color: var(--text);
	}
	.options {
		display: grid;
		grid-template-columns: 1fr;
		gap: 0.4rem;
	}
	@media (min-width: 30rem) {
		.options.many {
			grid-template-columns: 1fr 1fr;
		}
	}
	/* (numbers and short names: several to a row) */
	.options.short {
		grid-template-columns: repeat(auto-fit, minmax(4.5rem, 1fr));
	}
	.option.correct {
		border-color: var(--positive);
		background: color-mix(in srgb, var(--positive) 18%, var(--surface));
	}
	.option.wrong {
		border-color: var(--negative);
		color: var(--negative);
	}
	.actions {
		display: flex;
		gap: 0.5rem;
		justify-content: center;
		flex-wrap: wrap;
	}
	.keys {
		flex: none;
	}
	/* a phone held sideways: the question (and a lesson's text) left, the answer right, the piano below */
	@media (orientation: landscape) and (max-height: 32rem) {
		.question {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			grid-template-rows: minmax(0, 1fr);
			grid-template-areas: 'ask side';
			gap: 0.4rem 1rem;
		}
		.question.has-intro {
			grid-template-rows: fit-content(60%) minmax(0, 1fr);
			grid-template-areas: 'intro side' 'ask side';
		}
		.question.has-piano {
			grid-template-rows: minmax(0, 1fr) auto;
			grid-template-areas: 'ask side' 'keys keys';
		}
		.question.has-intro.has-piano {
			grid-template-rows: fit-content(60%) minmax(0, 1fr) auto;
			grid-template-areas: 'intro side' 'ask side' 'keys keys';
		}
		.intro {
			grid-area: intro;
			max-height: none;
		}
		.ask {
			grid-area: ask;
		}
		.side {
			grid-area: side;
			justify-content: center;
			min-height: 0;
			overflow-y: auto;
		}
		.keys {
			grid-area: keys;
		}
	}
</style>
