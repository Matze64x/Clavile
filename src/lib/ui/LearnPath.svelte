<!--
	A list of lessons in groups, in the order they're meant to be taken: completed lessons are
	ticked, the next one to do is highlighted. A topic's page and the learning plan use it; whatever
	the page adds (children) comes after the lessons.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import PageBar from './PageBar.svelte';

	export interface LessonItem {
		readonly id: string;
		readonly name: string;
		readonly summary: string;
	}

	let {
		title,
		intro,
		groups,
		isDone,
		onexit,
		onlesson,
		children,
	}: {
		title: string;
		/** A line under the title */
		intro: string;
		groups: readonly { heading: string; note?: string; lessons: readonly LessonItem[] }[];
		isDone: (id: string) => boolean;
		onexit: () => void;
		onlesson: (lesson: string) => void;
		children?: Snippet;
	} = $props();

	const all = $derived(groups.flatMap((g) => g.lessons));
	const done = $derived(all.filter((l) => isDone(l.id)).length);
	const next = $derived(all.find((l) => !isDone(l.id))?.id);
</script>

<div class="learn">
	<PageBar {title} backLabel="Back to the menu" onback={onexit}>
		<span class="muted">{done} / {all.length}</span>
	</PageBar>
	<p class="intro muted">{intro}</p>
	{#each groups as group (group.heading)}
		<h3 class="level">{group.heading}</h3>
		{#if group.note}<p class="note muted">{group.note}</p>{/if}
		<ol class="lessons">
			{#each group.lessons as lesson (lesson.id)}
				{@const finished = isDone(lesson.id)}
				<li>
					<button class="lesson" class:next={lesson.id === next} onclick={() => onlesson(lesson.id)}>
						<span class="mark" class:done={finished} aria-hidden="true">{finished ? '✓' : ''}</span>
						<span class="text">
							<strong>{lesson.name}</strong>
							<span class="muted">{lesson.summary}</span>
						</span>
						<span class="sr">{finished ? 'completed' : 'not completed yet'}</span>
					</button>
				</li>
			{/each}
		</ol>
	{/each}
	{@render children?.()}
</div>

<style>
	.learn {
		max-width: 44rem;
		margin: 0 auto;
		padding: 0.5rem max(1rem, env(safe-area-inset-left)) 2rem;
	}
	.intro {
		margin: 0.5rem 0 0;
	}
	.note {
		margin: -0.25rem 0 0.5rem;
		font-size: 0.9rem;
	}
	.level {
		font-size: 1rem;
		color: var(--muted);
		margin: 1.5rem 0 0.5rem;
	}
	.lessons {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.5rem;
	}
	.lesson {
		position: relative;
		width: 100%;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		text-align: left;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.75rem;
		padding: 0.65rem 0.9rem;
	}
	.lesson.next {
		border-color: var(--accent);
	}
	.mark {
		flex: none;
		width: 1.6rem;
		height: 1.6rem;
		border-radius: 50%;
		border: 2px solid var(--control-border);
		display: grid;
		place-items: center;
		font-size: 0.9rem;
		font-weight: 700;
	}
	.mark.done {
		background: var(--positive);
		border-color: var(--positive);
		color: var(--surface);
	}
	.text {
		display: grid;
		gap: 0.15rem;
	}
	.text .muted {
		font-size: 0.85rem;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
</style>
