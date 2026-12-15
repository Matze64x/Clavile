<!--
	The app's settings: Keel's Settings dialog (Appearance, the app's sections, Devices, Data, App)
	with Clavile's own sections: how days are counted (part of the data: the same on every synced
	device) and the piano's sound. Each topic's own settings are on its card and practice screen.
-->
<script lang="ts">
	import { DAY_STARTS, setPreferences } from '../core';
	import { DaysSection, SettingsDialog, SettingsSection, type DaysChange } from 'keel/settings';
	import { settings } from './settings.svelte';
	import { updates } from './updates.svelte';
	import type { ClavileSync } from './sync';
	import type { Workspace } from './workspace.svelte';

	let {
		workspace,
		sync,
		busy,
		loadFailed,
		onimport,
		onexport,
		onclear,
		onclose,
	}: {
		workspace: Workspace;
		sync: ClavileSync;
		/** The data isn't loaded (yet): no file actions */
		busy: boolean;
		/** The stored data couldn't be read: clearing it is the way out */
		loadFailed: boolean;
		/** The file actions; each closes the dialog first. They must start right in the click
		 * (browsers allow a file chooser or download only directly after one) */
		onimport: () => void;
		onexport: () => void;
		/** Deletes the data on this device (confirmed in Keel's dialog); closes the dialog */
		onclear: () => void;
		onclose: () => void;
	} = $props();

	const changeDays = (changes: DaysChange) =>
		workspace.edit(changes.dayStart !== undefined ? 'Change the day start' : 'Change the week start', (d, now) => setPreferences(d, changes, now), { undoable: false });
</script>

<SettingsDialog
	bind:theme={() => settings.theme, (v) => (settings.theme = v)}
	{workspace}
	{sync}
	{updates}
	{busy}
	{loadFailed}
	clears="all practice rounds, lessons, songs and settings"
	{onimport}
	{onexport}
	{onclear}
	{onclose}
>
	<DaysSection
		dayStart={workspace.data.preferences.dayStart}
		weekStart={workspace.data.preferences.weekStart}
		dayStarts={DAY_STARTS}
		disabled={busy || !workspace.hasProfile}
		note="For the statistics: a round finished before the new day starts counts for the day before."
		onchange={changeDays}
	/>
	<SettingsSection title="Piano" value={settings.sound ? 'Sound on' : 'Sound off'}>
		<label class="switch-row">
			<input type="checkbox" role="switch" bind:checked={() => settings.sound, (v) => (settings.sound = v)} />
			<span>Sound</span>
		</label>
		<p class="muted note">On this device only. iPhones play it even with the ring switch on silent.</p>
	</SettingsSection>
</SettingsDialog>

<style>
	.switch-row {
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}
</style>
