<!--
	The learning plan: every step of the course in the order it's taken, by stage: each lesson, and
	after it the practice of what it taught; ticked off as they're done. (The same plan as
	LEARNING-PLAN.md.)
-->
<script lang="ts">
	import type { ClavileData } from '../../core';
	import { STAGES, PASS_MARK, type CourseStep } from '../../course/plan';
	import LearnPath from '../ui/LearnPath.svelte';
	import { isDoneId, pathItem, stepOfId } from './steps';

	let { data, onexit, onstep }: { data: ClavileData; onexit: () => void; onstep: (step: CourseStep) => void } = $props();

	const groups = $derived(STAGES.map((stage, i) => ({ heading: `${i + 1} · ${stage.name}`, note: stage.goal, items: stage.steps.map((s) => pathItem(data, s, true)) })));
</script>

<LearnPath
	title="Learning plan"
	intro={`From your first key to fluent harmony: four stages, each lesson a few minutes on the piano, followed by practice of what it taught (${PASS_MARK} of 10 right at the first try passes).`}
	{groups}
	isDone={(id) => isDoneId(data, id)}
	{onexit}
	onitem={(id) => onstep(stepOfId(id))}
/>
