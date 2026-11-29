<!--
	The learning plan: every lesson of the course in the order it's taught, by stage, ticked off as
	they're completed. (The same plan as LEARNING-PLAN.md.)
-->
<script lang="ts">
	import { isLessonDone, type ClavileData } from '../../core';
	import { gameInfo, type GameKind } from '../../games/catalog';
	import { courseLessonDef, STAGES } from '../../games/course';
	import LearnPath from '../ui/LearnPath.svelte';

	let { data, onexit, onlesson }: { data: ClavileData; onexit: () => void; onlesson: (kind: GameKind, lesson: string) => void } = $props();

	const groups = $derived(
		STAGES.map((stage, i) => ({
			heading: `${i + 1} · ${stage.name}`,
			note: stage.goal,
			lessons: stage.lessons.map((l) => {
				const def = courseLessonDef(l);
				return { id: `${l.kind}/${l.lesson}`, name: def.title, summary: `${gameInfo(l.kind).name} · ${def.summary}` };
			}),
		})),
	);

	function isDone(id: string): boolean {
		const [kind, lesson] = id.split('/') as [GameKind, string];
		return isLessonDone(data, kind, lesson);
	}
</script>

<LearnPath
	title="Learning plan"
	intro="From your first key to fluent harmony: four stages, each lesson a few minutes on the piano. Practise each topic on the menu along the way."
	{groups}
	{isDone}
	{onexit}
	onlesson={(id) => {
		const [kind, lesson] = id.split('/') as [GameKind, string];
		onlesson(kind, lesson);
	}}
/>
