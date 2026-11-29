<!-- A topic's own settings, as the catalog declares them (`TopicInfo.settings`); changes apply at once. -->
<script lang="ts">
	import { setSetting, settingsOf } from '../core';
	import { topicInfo, type TopicKind } from '../course/catalog';
	import { attempt } from './attempt';
	import Modal from './ui/Modal.svelte';
	import Segmented from './ui/Segmented.svelte';
	import type { Workspace } from './workspace.svelte';

	let { workspace, kind, onclose }: { workspace: Workspace; kind: TopicKind; onclose: () => void } = $props();
	const info = $derived(topicInfo(kind));
	const values = $derived(settingsOf(workspace.data, kind));
	let failure = $state<string | null>(null);

	function set(key: string, value: string) {
		failure = null;
		void attempt(
			(text) => (failure = text),
			() => workspace.edit(`Change ${info.name} settings`, (d, now) => setSetting(d, kind, key, value, now), { undoable: false }),
		);
	}
</script>

<Modal title={`${info.name} settings`} {onclose}>
	<div class="settings">
		{#each info.settings as def (def.key)}
			<div class="setting">
				<span class="label">{def.label}</span>
				<Segmented label={def.label} options={def.options} bind:value={() => values[def.key]!, (v) => set(def.key, v)} />
				<p class="note">{def.options.find((o) => o.value === values[def.key])?.note}</p>
			</div>
		{/each}
		<p class="note">For {info.name} on all synced devices.</p>
		{#if failure}<p class="error" role="alert">{failure}</p>{/if}
		<div class="buttons"><button class="primary" onclick={onclose}>Done</button></div>
	</div>
</Modal>

<style>
	.settings {
		display: grid;
		gap: 1rem;
	}
	.setting {
		display: grid;
		gap: 0.35rem;
		justify-items: start;
	}
	.label {
		font-weight: 600;
	}
	.note {
		margin: 0;
		font-size: 0.85rem;
		color: var(--muted);
	}
	.error {
		margin: 0;
		color: var(--negative);
	}
	.buttons {
		display: flex;
		justify-content: flex-end;
	}
</style>
