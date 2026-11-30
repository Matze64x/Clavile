<!--
	A lesson: its pages one at a time, Back and Next between them. A page with a task must be
	answered before going on (once answered, it stays answered while the lesson is open). The lesson
	counts as completed when its last page is done; then its button leads to the course's next step
	not done yet (often practicing what the lesson taught).
-->
<script lang="ts">
	import { completeLesson, isLessonDone, settingsOf } from '../../core';
	import { topicInfo, LABELS_SETTING, lessonDef, MISTAKES_SETTING, type TopicKind } from '../../course/catalog';
	import { pianoRange } from '../../course/quiz';
	import type { KeyLabels } from '../../course/topic';
	import { attempt, notices } from 'keel/ui';
	import Piano from '../piano/Piano.svelte';
	import PageBar from '../ui/PageBar.svelte';
	import type { Workspace } from '../workspace.svelte';
	import Illustration from './Illustration.svelte';
	import Question from './Question.svelte';
	import Screen from './Screen.svelte';
	import { formatText } from './text';

	let {
		workspace,
		kind,
		lesson,
		onexit,
		onnext,
	}: {
		workspace: Workspace;
		kind: TopicKind;
		lesson: string;
		onexit: () => void;
		/** The course's next step not done yet, and its button's label (null: none) */
		onnext: { readonly label: string; readonly go: () => void } | null;
	} = $props();

	const def = $derived(lessonDef(kind, lesson)!);
	const info = $derived(topicInfo(kind));
	const values = $derived(settingsOf(workspace.data, kind));
	const labels = $derived(values[LABELS_SETTING] as KeyLabels);
	const mistakes = $derived(values[MISTAKES_SETTING] === 'show' ? 'show' : 'retry');

	let index = $state(0);
	/** Pages whose task was answered */
	let answered = $state<number[]>([]);
	const page = $derived(def.pages[index]!);
	const last = $derived(index === def.pages.length - 1);
	const canGoOn = $derived(!page.task || answered.includes(index));
	const done = $derived(isLessonDone(workspace.data, kind, lesson));

	function onanswered() {
		answered = [...answered, index];
		if (last) complete();
	}

	function forward() {
		if (!canGoOn) return;
		if (!last) index++;
		else {
			complete();
			if (onnext) onnext.go();
			else onexit();
		}
	}

	/** Completion saved (or under way) in this visit: saved once only */
	let completing = false;

	function complete() {
		if (done || completing) return;
		completing = true;
		void attempt(
			(text) => notices.error(text),
			() => workspace.edit(`Complete ${def.title}`, (d, now) => completeLesson(d, kind, lesson, now), { undoable: false }),
		);
	}

	const range = $derived(pianoRange(page));
</script>

<Screen>
	{#snippet top()}
		<PageBar backLabel={`Back to ${info.name}`} onback={onexit}>
			{#snippet title()}<strong>{def.title}</strong>{/snippet}
			<span class="muted">{index + 1} / {def.pages.length}</span>
		</PageBar>
	{/snippet}
	{#key index}
		{#if page.text.length}
			<div class="text" class:short={!!page.task}>
				{#each page.text as paragraph, i (i)}<p>{@html formatText(paragraph)}</p>{/each}
			</div>
		{/if}
		{#snippet nav()}
			<div class="nav">
				<button onclick={() => index--} disabled={index === 0}>Back</button>
				<button class="primary" onclick={forward} disabled={!canGoOn}>{last ? (onnext?.label ?? 'Done') : 'Next'}</button>
			</div>
		{/snippet}
		{#if page.task}
			<Question question={page.task} {labels} {mistakes} answered={answered.includes(index)} {onanswered}>
				{#snippet next()}{@render nav()}{/snippet}
				{#snippet aside()}<button onclick={() => index--} disabled={index === 0}>Back</button>{/snippet}
			</Question>
		{:else}
			<div class="show">
				<Illustration display={page} />
			</div>
			{@render nav()}
			{#if !page.noPiano}
				<Piano low={range[0]} high={range[1]} marks={new Map((page.marks ?? []).map((k) => [k, 'mark' as const]))} labels={page.labels ?? labels} />
			{/if}
		{/if}
	{/key}
</Screen>

<style>
	.text {
		flex: 0 1 auto;
		min-height: 0;
		overflow-y: auto;
	}
	.text p {
		margin: 0 0 0.6rem;
	}
	.text.short {
		max-height: 40%;
	}
	.show {
		flex: 1 1 auto;
		min-height: 0;
		display: flex;
		flex-direction: column;
		justify-content: center;
	}
	.nav {
		display: flex;
		justify-content: space-between;
		gap: 0.5rem;
		width: 100%;
	}
</style>
