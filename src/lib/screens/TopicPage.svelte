<!--
	A topic's page: its steps of the course in order (each lesson, then the practice of what it
	taught), ticked when done, the next one highlighted. Every level can also be practiced any time
	from the topic's card on the menu.
-->
<script lang="ts">
	import type { ClavileData } from '../../core';
	import { topicInfo, type TopicKind } from '../../course/catalog';
	import { PASS_MARK, STEPS, type CourseStep } from '../../course/plan';
	import LearnPath from '../ui/LearnPath.svelte';
	import { isDoneId, pathItem, stepOfId } from './steps';

	let { data, kind, onexit, onstep }: { data: ClavileData; kind: TopicKind; onexit: () => void; onstep: (step: CourseStep) => void } = $props();

	const info = $derived(topicInfo(kind));
	const groups = $derived([{ heading: 'Lessons and practice', items: STEPS.filter((s) => s.kind === kind).map((s) => pathItem(data, s, false)) }]);
</script>

<LearnPath title={info.name} intro={info.tagline} {groups} isDone={(id) => isDoneId(data, id)} {onexit} onitem={(id) => onstep(stepOfId(id))}>
	<p class="muted more">A practice step is passed with {PASS_MARK} of 10 right at the first try. Any level can be practiced again any time from the topic's card on the menu.</p>
</LearnPath>

<style>
	.more {
		margin-top: 1.25rem;
	}
</style>
