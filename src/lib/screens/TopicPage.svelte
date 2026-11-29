<!--
	A topic's page: its lessons in order (ticked when completed, the next one highlighted) and what
	each practice level asks.
-->
<script lang="ts">
	import { isLessonDone, type ClavileData } from '../../core';
	import { topicInfo, type TopicKind } from '../../course/catalog';
	import { levelText } from '../display';
	import LearnPath from '../ui/LearnPath.svelte';

	let { data, kind, onexit, onlesson }: { data: ClavileData; kind: TopicKind; onexit: () => void; onlesson: (lesson: string) => void } = $props();

	const info = $derived(topicInfo(kind));
	const groups = $derived([{ heading: 'Lessons', lessons: info.lessonDefs.map((l) => ({ id: l.id, name: l.title, summary: l.summary })) }]);
	const practice = $derived(info.levels.map((points, i) => ({ points, text: info.levelTexts[i]! })));
</script>

<LearnPath title={info.name} intro={info.tagline} {groups} isDone={(id) => isLessonDone(data, kind, id)} {onexit} {onlesson}>
	<h3 class="level">Practice levels</h3>
	<ul class="levels">
		{#each practice as level (level.points)}
			<li><span class="points">{levelText(level.points)}</span> {level.text}</li>
		{/each}
	</ul>
	<p class="muted">Start a practice round from the topic's card on the menu.</p>
</LearnPath>

<style>
	.level {
		font-size: 1rem;
		color: var(--muted);
		margin: 1.5rem 0 0.5rem;
	}
	.levels {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: 0.3rem;
	}
	.points {
		display: inline-block;
		min-width: 4.5rem;
		color: var(--accent);
		font-weight: 600;
	}
</style>
