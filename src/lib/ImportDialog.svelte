<script lang="ts">
	import type { ChangeCounts, ConflictReason, MergeResult } from '../core';
	import { topicInfo } from '../course/catalog';
	import { formatDay, levelText, plural } from './display';
	import { Modal, Segmented } from 'keel/ui';
	import type { ImportCandidate } from './workspace.svelte';

	let { candidate, onapply, onclose }: { candidate: ImportCandidate; onapply: (name: 'here' | 'file') => void; onclose: () => void } = $props();

	/** The profile's name after the import, when the file names it differently: the one here, or the file's */
	let keepName = $state<'here' | 'file'>('here');

	const REASONS: Record<ConflictReason, string> = {
		'changed-on-both-sides': 'was played on both sides; the later one is kept',
		'deleted-and-changed': 'was deleted on one side, played on the other; it is kept',
	};

	function describe(counts: ChangeCounts, what: string): string | null {
		const parts = [counts.added && `${counts.added} added`, counts.changed && `${counts.changed} changed`].filter(Boolean);
		return parts.length ? `${what}: ${parts.join(', ')}` : null;
	}

	function conflictLines(conflicts: MergeResult['conflicts']) {
		return [
			...conflicts.rounds.map((c) => `${topicInfo(c.kept.kind).name} (${levelText(c.kept.level)}, started ${formatDay(c.kept.started)}) ${REASONS[c.reason]}`),
			...conflicts.songs.map((c) => `Song “${c.kept.title || 'Untitled'}” ${REASONS[c.reason]}`),
		];
	}

	const changes = $derived.by(() => {
		if (!candidate.ok) return [];
		const c = candidate.plan.changes;
		return [describe(c.rounds, 'Practice rounds'), describe(c.songs, 'Songs'), c.settings ? `Settings: ${c.settings} ${c.settings === 1 ? 'topic' : 'topics'} changed` : null, c.lessons ? `Lessons: ${c.lessons} completed` : null, c.preferences ? 'Day and week start: changed' : null].filter((x) => x !== null);
	});
	const conflicts = $derived(candidate.ok ? conflictLines(candidate.plan.merge.conflicts) : []);
</script>

<Modal title={`Import “${candidate.fileName}”`} {onclose}>
	{#if !candidate.ok}
		<p class="error">The file can't be imported:</p>
		<ul class="issues">
			{#each candidate.errors.slice(0, 20) as issue, i (i)}
				<li><code>{issue.path || 'file'}</code> {issue.message}</li>
			{/each}
			{#if candidate.errors.length > 20}<li>… and {candidate.errors.length - 20} more</li>{/if}
		</ul>
		<div class="buttons">
			<!-- svelte-ignore a11y_autofocus -->
			<button onclick={onclose} autofocus>OK</button>
		</div>
	{:else}
		{#if candidate.profile}
			{@const into = candidate.profile}
			<p class="into">{into.pid === null ? `Into a new profile “${into.name}”` : `Merge into “${into.name}”`}</p>
			{#if into.nameInFile}
				<Segmented
					label="Name"
					options={[
						{ value: 'here', label: into.name },
						{ value: 'file', label: into.nameInFile },
					]}
					bind:value={keepName}
				/>
			{/if}
		{/if}
		{#if changes.length === 0}
			<p>Nothing new in this file.</p>
		{:else}
			<p>Importing (nothing is removed):</p>
			<ul>
				{#each changes as line (line)}<li>{line}</li>{/each}
			</ul>
		{/if}
		{#if conflicts.length > 0}
			<p>{plural(conflicts.length, 'conflict')}, resolved automatically:</p>
			<ul class="issues">
				{#each conflicts as line, i (i)}<li>{line}</li>{/each}
			</ul>
		{/if}
		{#if candidate.warnings.length > 0}
			<details>
				<summary>{plural(candidate.warnings.length, 'note')} about the file</summary>
				<ul class="issues">
					{#each candidate.warnings as issue, i (i)}<li><code>{issue.path}</code> {issue.message}</li>{/each}
				</ul>
			</details>
		{/if}
		<p class="hint">You can undo the import afterwards.</p>
		<div class="buttons">
			<button onclick={onclose}>Cancel</button>
			<!-- svelte-ignore a11y_autofocus -->
			<button class="primary" onclick={() => onapply(keepName)} autofocus>Import</button>
		</div>
	{/if}
</Modal>

<style>
	.issues {
		max-height: 40vh;
		overflow: auto;
		font-size: 0.9rem;
	}
	.error {
		color: var(--negative);
	}
	.into {
		font-weight: 600;
	}
	.hint {
		font-size: 0.85rem;
		color: var(--muted);
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 0.5rem;
	}
</style>
