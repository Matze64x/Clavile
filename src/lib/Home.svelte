<!--
	The menu: the course (progress, its next step: a lesson or practicing one, the learning plan), the
	statistics and the songs, then mixed
	practice at the points picked, then each topic with its round to continue, a new round at the
	level picked on its wheel, its lessons and settings. The cards are folded to their icon and name
	(as in Cogito: a clean menu); a tap opens one (and folds the others), a marker shows a round
	waiting to be continued.
-->
<script lang="ts">
	import { currentRound, isLessonDone, isLevelTaught, levelRecord, nextCourseStep, reviewDue, statistics, stepsDone, type Round } from '../core';
	import { clock } from './clock.svelte';
	import { ALL_LEVELS, TOPICS, lessonDef, lessonForLevel, randomChoice, type TopicKind, type Level } from '../course/catalog';
	import { courseLessonDef, PASS_MARK, STEPS, type CourseStep } from '../course/plan';
	import { practiceText } from './screens/steps';
	import { levelText } from './display';
	import TopicSettingsDialog from './TopicSettingsDialog.svelte';
	import TopicIcon from './ui/TopicIcon.svelte';
	import GearIcon from './ui/GearIcon.svelte';
	import LevelWheel from './ui/LevelWheel.svelte';
	import PlayIcon from './ui/PlayIcon.svelte';
	import type { Workspace } from './workspace.svelte';

	let {
		workspace,
		starting,
		onplay,
		onnew,
		onlearn,
		onstep,
		onplan,
		onstats,
		onsongs,
	}: {
		workspace: Workspace;
		/** The round being prepared, if any */
		starting: { kind: TopicKind; level: Level } | null;
		onplay: (round: Round) => void;
		onnew: (kind: TopicKind, level: Level) => void;
		onlearn: (kind: TopicKind) => void;
		/** Takes a step of the course */
		onstep: (step: CourseStep) => void;
		onplan: () => void;
		onstats: () => void;
		onsongs: () => void;
	} = $props();

	const courseDone = $derived(stepsDone(workspace.data));
	const upNext = $derived(nextCourseStep(workspace.data));
	/** Levels due for review (counted again as time passes, and when the data changes) */
	const due = $derived(reviewDue(workspace.data, clock.now));
	const reviewRound = $derived(currentRound(workspace.data, 'review'));
	/** The review is the main button: one is under way, enough is due, or the course is done */
	const reviewFirst = $derived(!!reviewRound || (due.count > 0 && (due.first || upNext === null)));

	const stats = $derived(statistics(workspace.data, clock.today, 1));

	let settingsFor = $state<TopicKind | null>(null);

	/**
	 * The level each wheel is at (per round, and 'random'), remembered on this device only: a
	 * convenience. Turning a wheel never starts a round: only its button does.
	 */
	const LEVELS_KEY = 'clavile-menu-levels';
	type WheelKey = TopicKind | 'random';
	let chosen = $state.raw<Partial<Record<WheelKey, Level>>>(storedLevels());
	/** The card shown open (one at a time; remembered on this device), null: all folded */
	const OPEN_KEY = 'clavile-menu-open';
	let open = $state<WheelKey | null>(storedOpen());

	function storedOpen(): WheelKey | null {
		try {
			const stored = localStorage.getItem(OPEN_KEY);
			if (stored === 'random' || TOPICS.some((g) => g.kind === stored)) return stored as WheelKey;
		} catch {
			// (no storage: all folded)
		}
		return null;
	}

	function toggle(key: WheelKey) {
		open = open === key ? null : key;
		try {
			if (open) localStorage.setItem(OPEN_KEY, open);
			else localStorage.removeItem(OPEN_KEY);
		} catch {
			// (not remembered then)
		}
	}

	/** Whether the round being made was the random one (its button then says so) */
	let rolled = $state(false);

	function storedLevels(): Partial<Record<WheelKey, Level>> {
		try {
			const stored: unknown = JSON.parse(localStorage.getItem(LEVELS_KEY) ?? '{}');
			if (stored && typeof stored === 'object') return stored as Partial<Record<WheelKey, Level>>;
		} catch {
			// (no storage, or something else in it: the wheels start at the lowest level)
		}
		return {};
	}

	/** A wheel's level: the remembered one if still offered, else the lowest */
	function levelOf(key: WheelKey, offered: readonly Level[]): Level {
		const level = chosen[key];
		return level !== undefined && offered.includes(level) ? level : offered[0]!;
	}

	function choose(key: WheelKey, level: Level) {
		chosen = { ...chosen, [key]: level };
		try {
			localStorage.setItem(LEVELS_KEY, JSON.stringify(chosen));
		} catch {
			// (not remembered then)
		}
	}

	function playRandom() {
		const choice = randomChoice(levelOf('random', ALL_LEVELS), Math.random, (c) => isLevelTaught(workspace.data, c.kind, c.level));
		if (!choice) return;
		rolled = true;
		onnew(choice.kind, choice.level);
	}

	function playLevel(kind: TopicKind, level: Level) {
		rolled = false;
		onnew(kind, level);
	}

	/** "12 rounds" practiced (hints aren't counted against anyone: using them is the player's choice) */
	function solvedText(kind: TopicKind): string | null {
		const solved = workspace.data.rounds.filter((g) => g.kind === kind && g.finished !== null).length;
		return solved ? `${solved} ${solved === 1 ? 'round' : 'rounds'}` : null;
	}
</script>

<div class="home">
	<section class="course" aria-label="Course">
		<div class="course-head">
			<h2>Course</h2>
			<span class="muted">{courseDone} / {STEPS.length} steps</span>
		</div>
		<div class="bar" role="progressbar" aria-label="Course progress" aria-valuemin="0" aria-valuemax={STEPS.length} aria-valuenow={courseDone}>
			<span style:width={`${(courseDone / STEPS.length) * 100}%`}></span>
		</div>
		{#snippet next(primary: boolean)}
			{#if upNext?.type === 'lesson'}
				{@const def = courseLessonDef(upNext)}
				<button class="continue-lesson" class:primary onclick={() => onstep(upNext)}>
					<span>{courseDone ? 'Continue' : 'Start'}: <b>{def.title}</b></span>
					<span class="sub">{TOPICS.find((g) => g.kind === upNext.kind)!.name} · {def.summary}</span>
				</button>
			{:else if upNext}
				<button class="continue-lesson" class:primary disabled={starting !== null} onclick={() => onstep(upNext)}>
					<span>Practice: <b>{practiceText(upNext.kind, upNext.level)}</b></span>
					<span class="sub">{TOPICS.find((g) => g.kind === upNext.kind)!.name} · {levelText(upNext.level)} · {PASS_MARK} of 10 right at the first try to pass</span>
				</button>
			{:else}
				<p>The whole course is done. Keep practicing: it's what makes it stick.</p>
			{/if}
		{/snippet}
		{#snippet review(primary: boolean)}
			{#if reviewRound}
				<button class="continue-lesson" class:primary disabled={starting !== null} onclick={() => onplay(reviewRound)}>
					<span>Continue: <b>Review</b></span>
					<span class="sub">{reviewRound.progress.length} of 10 answered</span>
				</button>
			{:else if due.count > 0}
				<button class="continue-lesson" class:primary disabled={starting !== null} onclick={() => onnew('review', 1)}>
					<span>{starting?.kind === 'review' ? 'Making…' : primary ? 'First a review' : 'Review'}: <b>{due.count} {due.count === 1 ? 'level' : 'levels'} due</b></span>
					<span class="sub">Ten questions mixing what you've learned, the most due first</span>
				</button>
			{/if}
		{/snippet}
		{#if reviewFirst}
			{@render review(true)}
			{@render next(false)}
		{:else}
			{@render next(true)}
			{@render review(false)}
		{/if}
		<button class="link" onclick={onplan}>Learning plan ›</button>
	</section>
	<button class="summary" onclick={onstats}>
		<span><b>{stats.today}</b> {stats.today === 1 ? 'point' : 'points'} today</span>
		<span class="muted">{stats.streak > 1 ? `${stats.streak} days in a row · ` : ''}{stats.week} this week</span>
		<span class="go">Statistics ›</span>
	</button>
	<button class="summary songs" onclick={onsongs}>
		<span><b>{workspace.data.songs.length}</b> {workspace.data.songs.length === 1 ? 'song' : 'songs'}</span>
		<span class="muted">Write songs down and play along</span>
		<span class="go">Songs ›</span>
	</button>
	<section class="card" class:open={open === 'random'} aria-label="Mixed practice">
		<div class="head">
			<button class="fold" aria-expanded={open === 'random'} aria-controls="card-random" onclick={() => toggle('random')}>
				<h2><TopicIcon kind="random" />Mixed practice</h2>
				<span class="chevron" aria-hidden="true">›</span>
			</button>
		</div>
		{#if open === 'random'}
			<div class="body" id="card-random">
				<p class="muted">A round from a topic you've learned, at the points you pick: the more points, the harder.</p>
				<div class="new">
					<LevelWheel levels={ALL_LEVELS} value={levelOf('random', ALL_LEVELS)} label="Points for mixed practice" onchange={(l) => choose('random', l)} />
					<button class="primary play" aria-label="Practice" title="Practice a random topic" disabled={starting !== null} onclick={playRandom}>{#if starting && rolled}…{:else}<PlayIcon />{/if}</button>
				</div>
			</div>
		{/if}
	</section>
	{#each TOPICS as info (info.kind)}
		{@const current = currentRound(workspace.data, info.kind)}
		{@const shown = open === info.kind}
		<section class="card" class:open={shown} aria-label={info.name}>
			<div class="head">
				<button class="fold" aria-expanded={shown} aria-controls={`card-${info.kind}`} onclick={() => toggle(info.kind)}>
					<h2><TopicIcon kind={info.kind} />{info.name}</h2>
					{#if current && !shown}<span class="waiting">Unfinished</span>{/if}
					<span class="chevron" aria-hidden="true">›</span>
				</button>
			</div>
			{#if shown}
				{@const learned = info.lessons.filter((l) => isLessonDone(workspace.data, info.kind, l)).length}
				{@const solved = solvedText(info.kind)}
				{@const level = levelOf(info.kind, info.levels)}
				{@const record = levelRecord(workspace.data, info.kind, level)}
				{@const higher = info.levels[info.levels.indexOf(level) + 1]}
				<div class="body" id={`card-${info.kind}`}>
					<p class="muted">{info.tagline}</p>
					{#if current}
						<button class="primary continue" disabled={starting !== null} onclick={() => onplay(current)}>Continue · {levelText(current.level)}</button>
					{/if}
					<div class="new">
						<LevelWheel levels={info.levels} value={level} label={`${info.name} practice level`} onchange={(l) => choose(info.kind, l)} />
						<button disabled={starting !== null} aria-label={`Practice ${info.name}, ${levelText(level)}`} onclick={() => playLevel(info.kind, level)}>
							{starting?.kind === info.kind && !rolled ? '…' : 'Practice'}
						</button>
					</div>
					<p class="level-text muted">{info.levelTexts[info.levels.indexOf(level)]}</p>
					{#if record.recent.length}
						<p class="record">
							<span class="muted" title="Right at the first try, newest first">Last rounds: {record.recent.map((r) => `${r}/10`).join(' · ')}</span>
							{#if record.passed}<span class="passed">✓ Passed</span>{/if}
						</p>
					{/if}
					{#if !isLevelTaught(workspace.data, info.kind, level)}
						{@const lesson = lessonForLevel(info.kind, level)}
						<button class="link ready" onclick={() => onstep({ type: 'lesson', kind: info.kind, lesson })}>Taught in the lesson “{lessonDef(info.kind, lesson)!.title}” ›</button>
					{/if}
					{#if record.ready && higher !== undefined}
						<button class="link ready" onclick={() => choose(info.kind, higher)}>Two passed in a row: try {levelText(higher)} ›</button>
					{/if}
					<div class="foot">
						<button class="link" onclick={() => onlearn(info.kind)}>Lessons · {learned} / {info.lessons.length}</button>
						<span class="end">
							{#if solved}<span class="muted stats">{solved}</span>{/if}
							{#if info.settings.length}
								<button class="icon" aria-label={`${info.name} settings`} title={`${info.name} settings`} onclick={() => (settingsFor = info.kind)}><GearIcon /></button>
							{/if}
						</span>
					</div>
				</div>
			{/if}
		</section>
	{/each}
</div>

{#if settingsFor}
	<TopicSettingsDialog {workspace} kind={settingsFor} onclose={() => (settingsFor = null)} />
{/if}

<style>
	.home {
		display: grid;
		gap: 1rem;
		max-width: 44rem;
		margin: 0 auto;
		padding: 1rem max(1rem, env(safe-area-inset-left)) 2rem;
	}
	.course {
		display: grid;
		gap: 0.6rem;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.75rem;
		padding: 0.9rem 1rem;
	}
	.course-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
	}
	.course h2 {
		font-size: 1.3rem;
	}
	.bar {
		height: 0.45rem;
		border-radius: 999px;
		background: var(--border);
		overflow: hidden;
	}
	.bar span {
		display: block;
		height: 100%;
		background: var(--accent);
	}
	.continue-lesson {
		display: grid;
		gap: 0.1rem;
		text-align: left;
		padding: 0.6rem 0.9rem;
	}
	.continue-lesson .sub {
		font-size: 0.85rem;
		opacity: 0.85;
	}
	.course .link {
		justify-self: start;
	}
	.level-text {
		font-size: 0.85rem;
		margin-top: -0.3rem;
	}
	.record {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.75rem;
		font-size: 0.85rem;
		margin: -0.4rem 0 0;
	}
	.passed {
		color: var(--positive);
		font-weight: 600;
	}
	.ready {
		justify-self: start;
		font-size: 0.9rem;
		margin-top: -0.4rem;
	}
	.summary {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.25rem 0.75rem;
		text-align: left;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.75rem;
		padding: 0.75rem 1rem;
	}
	.summary b {
		color: var(--accent);
		font-size: 1.3rem;
	}
	.summary .go {
		margin-left: auto;
		color: var(--accent);
	}
	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.75rem;
		padding: 0.5rem 1rem;
	}
	.card.open {
		padding-bottom: 1rem;
	}
	.head {
		display: flex;
		align-items: center;
		gap: 0.25rem;
	}
	/* the whole folded row is the button */
	.fold {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 0.6rem;
		border: none;
		background: none;
		padding: 0.25rem 0;
		text-align: left;
		color: inherit;
	}
	.waiting {
		margin-left: auto;
		font-size: 0.8rem;
		color: var(--accent);
		border: 1px solid var(--accent);
		border-radius: 999px;
		padding: 0.05rem 0.55rem;
	}
	.chevron {
		margin-left: auto;
		color: var(--muted);
		font-size: 1.4rem;
		line-height: 1;
	}
	.waiting + .chevron {
		margin-left: 0.25rem;
	}
	.open .chevron {
		transform: rotate(90deg);
	}
	.body {
		display: grid;
		gap: 0.6rem;
		margin-top: 0.4rem;
	}
	h2 {
		margin: 0;
		font-size: 1.3rem;
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}
	h2 :global(.topic-icon) {
		width: 2.5rem;
		height: 2.5rem;
	}
	.icon {
		border: none;
		background: none;
		color: var(--muted);
		min-width: var(--tap);
		min-height: var(--tap);
		padding: 0;
		display: grid;
		place-items: center;
	}
	.icon :global(svg) {
		width: 1.2rem;
		height: 1.2rem;
	}
	p {
		margin: 0;
	}
	.continue {
		justify-self: start;
	}
	/* the wheel takes the room the button leaves: always one line */
	.new {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.75rem;
	}
	/* (one width for every card's button: the wheels line up) */
	.new button {
		min-width: 4.5rem;
	}
	.play {
		display: grid;
		place-items: center;
	}
	.play :global(svg) {
		width: 1.3rem;
		height: 1.3rem;
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.5rem;
		align-items: center;
	}
	.link {
		border: none;
		background: none;
		color: var(--accent);
		padding: 0;
		min-height: var(--tap);
	}
	.stats {
		font-size: 0.85rem;
	}
	.end {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		margin-left: auto;
	}
</style>
