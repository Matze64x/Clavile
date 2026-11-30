<script lang="ts">
	import { Random } from './course/random';
	import { untrack } from 'svelte';
	import { addRound, deleteRound, type Id, type SyncReport } from './core';
	import { topicInfo, type TopicKind, type Level } from './course/catalog';
	import { nextInCourse } from './course/plan';
	import Plan from './lib/screens/Plan.svelte';
	import { errorMessage } from './lib/errors';
	import Stats from './lib/stats/Stats.svelte';
	import { router } from './lib/router.svelte';
	import LessonView from './lib/screens/LessonView.svelte';
	import RoundView from './lib/screens/RoundView.svelte';
	import TopicPage from './lib/screens/TopicPage.svelte';
	import { clock } from './lib/clock.svelte';
	import Home from './lib/Home.svelte';
	import ImportDialog from './lib/ImportDialog.svelte';
	import { notices } from './lib/notices.svelte';
	import SettingsDialog from './lib/SettingsDialog.svelte';
	import GearIcon from './lib/ui/GearIcon.svelte';
	import { Workspace, type ImportCandidate } from './lib/workspace.svelte';
	import { DesktopSync } from './lib/sync/desktop-sync.svelte';
	import SyncSwitch from './lib/sync/SyncSwitch.svelte';
	import { SyncManager } from './lib/sync/manager.svelte';
	import { PhoneSync } from './lib/sync/phone-sync.svelte';
	import { settings } from './lib/settings.svelte';
	import { updates } from './lib/updates.svelte';

	// ---------------------------------------------------------------- pages (see router.svelte.ts)

	const route = $derived(router.route);
	$effect(() => router.start());
	const go = (hash: string) => router.go(hash);

	/**
	 * Where a lesson's ‹ leads: the page it was opened from (the menu, the learning plan or its
	 * topic). Opened directly (a reload, a link), its topic's page.
	 */
	let lessonFrom = $state<string | null>(null);
	function openLesson(kind: TopicKind, lesson: string, from: string) {
		lessonFrom = from;
		go(`#/learn/${kind}/${lesson}`);
	}
	/** On to the course's next lesson (opened from a topic's page: back leads to the new topic's) */
	function nextLesson(next: { kind: TopicKind; lesson: string }) {
		if (lessonFrom?.startsWith('#/learn/')) lessonFrom = `#/learn/${next.kind}`;
		router.replace(`#/learn/${next.kind}/${next.lesson}`);
	}

	const workspace = new Workspace();

	// "today" follows the data's day start (shared by all synced devices)
	$effect(() => {
		clock.dayStart = workspace.data.preferences.dayStart;
	});

	/** What a sync brought in, e.g. "Synced with Desktop. Practice rounds: 1 added, 2 changed." */
	function reportSync(report: SyncReport) {
		const c = report.changes.rounds;
		const counts = [c.added && `${c.added} added`, c.changed && `${c.changed} changed`, c.deleted && `${c.deleted} removed`].filter(Boolean);
		const lines = counts.length ? [`Practice rounds: ${counts.join(', ')}.`] : [];
		if (report.changes.settings) lines.push('Settings changed.');
		if (report.changes.preferences) lines.push('Day and week start changed.');
		if (report.changes.lessons) lines.push(`Lessons completed: ${report.changes.lessons}.`);
		notices.info(`Synced with ${report.peer.name}. ${lines.join(' ')}`);
	}
	const sync = workspace.isDesktop ? new DesktopSync(workspace, reportSync) : new PhoneSync(workspace, reportSync);

	// end-to-end tests reach the app and drive the sync through this (dev builds only; removed from
	// production builds)
	if (import.meta.env.DEV) Object.assign(window, { __clavileTest: { workspace, SyncManager, notices, sync } });
	let loadError = $state<string | null>(null);
	$effect(() => {
		const stop = workspace
			.start()
			.then(async (stopWorkspace) => {
				// syncing starts once the data is loaded
				const stopSync = await sync.start().catch((e: unknown) => {
					notices.error(`Syncing can’t start: ${errorMessage(e)}`);
					return () => {};
				});
				return () => {
					stopSync();
					stopWorkspace();
				};
			})
			.catch((e: unknown) => {
				loadError = errorMessage(e);
				return () => {};
			});
		return () => void stop.then((f) => f());
	});

	// the installed web app: its service worker, and new versions (see updates.svelte.ts)
	$effect(() => {
		const stop = updates.start(() => workspace.settled());
		return () => void stop.then((f) => f());
	});
	/** "New version available" was closed (until the next start) */
	let updateDismissed = $state(false);

	// ---------------------------------------------------------------- rounds

	const shownRound = $derived(route.page === 'round' ? workspace.data.rounds.find((g) => g.id === (route as { id: Id }).id) : undefined);
	// a round that isn't there (deleted, e.g. undone, or an old link): back to the menu
	$effect(() => {
		if (workspace.ready && route.page === 'round' && !shownRound) router.replace('');
	});

	let headerHeight = $state(0);
	let starting = $state<{ kind: TopicKind; level: Level } | null>(null);
	/**
	 * Starts a new practice round (with `again`'s questions: Play again, worth its points again);
	 * unfinished ones of the same topic are replaced (undo brings them back). Shown when it's ready
	 * if the player is still where they asked for it (the menu, or the finished round).
	 */
	function newRound(kind: TopicKind, level: Level, again?: string) {
		if (starting) return;
		starting = { kind, level };
		const from = route;
		void run(async () => {
			try {
				const info = topicInfo(kind);
				const replay = again === undefined ? undefined : (info.again?.(again, Random.seed()) ?? again);
				const questions = replay === undefined ? info.generate(level, Random.seed()) : { questions: replay, progress: info.startProgress(replay) };
				let id: Id | null = null;
				let replaced = false;
				await workspace.edit(`New ${topicInfo(kind).name}`, (d, now) => {
					// (all unfinished ones: a sync can bring an older one, which the menu wouldn't show)
					const unfinished = d.rounds.filter((g) => g.kind === kind && g.finished === null);
					replaced = unfinished.length > 0;
					const added = addRound(unfinished.reduce((acc, g) => deleteRound(acc, g.id), d), { kind, level, questions: questions.questions, progress: questions.progress }, now);
					id = added.id;
					return added.data;
				});
				if (route === from) {
					if (from.page === 'round') router.replace(`#/round/${id}`);
					else go(`#/round/${id}`);
				}
				if (replaced) notices.info('The unfinished round was discarded.', true);
				return null;
			} finally {
				starting = null;
			}
		});
	}

	// ---------------------------------------------------------------- import, export, settings

	// raw: a proxy would break the identity check of `candidate.from` in the workspace
	let candidate = $state.raw<ImportCandidate | null>(null);
	function closeDialog() {
		candidate = null;
	}
	// another tab changed the data: a planned import is based on old data, so drop it
	$effect(() => {
		void workspace.revision;
		candidate = null;
	});

	let settingsOpen = $state(false);

	function undo() {
		void run(async () => {
			const label = await workspace.undo();
			return label ? `Undone: ${label}` : 'Nothing to undo.';
		});
	}

	let runs = 0;
	/** The run whose message is shown (0: none of them) */
	let shownBy = 0;
	/** Runs an action and shows a failure instead of losing it in the console. */
	async function run(action: () => Promise<string | null>) {
		const id = ++runs;
		try {
			const text = await action();
			// an action that finishes late must not replace or clear the message of one started
			// after it; errors always show
			if (id < shownBy) return;
			if (text) notices.info(text);
			shownBy = text ? id : 0;
		} catch (e) {
			notices.error(`Something went wrong: ${errorMessage(e)}`);
		}
	}

	let fileInput: HTMLInputElement;

	function onFileChosen() {
		const file = fileInput.files?.[0];
		fileInput.value = ''; // so choosing the same file again triggers a change too
		if (file) {
			void run(async () => {
				candidate = workspace.planImport(file.name, await file.text());
				return null;
			});
		}
	}

	/** The browser picks the file with the file input; the desktop app with its own dialog */
	function importFile() {
		if (!workspace.isDesktop) return fileInput.click();
		void run(async () => {
			candidate = await workspace.chooseImport();
			return null;
		});
	}

	function applyImport() {
		const chosen = candidate;
		closeDialog();
		if (chosen?.ok) {
			void run(async () => {
				await workspace.applyImport(chosen);
				return 'Imported.';
			});
		}
	}

	function undoImport() {
		void run(async () => {
			await workspace.undoImport();
			return 'Import undone.';
		});
	}

	function exportFile() {
		// no await before exportFile: browsers only allow sharing/downloading directly after a click
		void run(async () => ((await workspace.exportFile()) ? 'Exported.' : null));
	}

	// a notice offering undo goes away once that undo isn't possible any more (e.g. after a move)
	$effect(() => {
		if (workspace.undoLabel !== null) return;
		for (const n of untrack(() => notices.list)) if (n.undo) notices.dismiss(n.id);
	});

	const busy = $derived(!workspace.ready || loadError !== null);
</script>

<!-- iOS greys out files for a strict filter on some versions, so text files are allowed too -->
<input type="file" accept=".json,application/json,text/plain" hidden bind:this={fileInput} onchange={onFileChosen} />

<header bind:offsetHeight={headerHeight}>
	<div class="title">
		<h1><a href="#/" onclick={(e) => (e.preventDefault(), router.home())}><img class="logo" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />Clavile</a></h1>
	</div>
	<div class="tools">
		<SyncSwitch {sync} />
		<button class="tab icon" aria-label="Settings" title="Settings" onclick={() => (settingsOpen = true)}>
			<GearIcon />
		</button>
	</div>
</header>

<!-- (pages that fit the screen, like a round, size themselves by the header's height) -->
<main style:--header-height={`${headerHeight}px`}>
	{#if loadError}
		<p class="notice error" role="alert">Your data can't be loaded: {loadError}{workspace.unreadable ? ' To start over, clear it in Settings.' : ''}</p>
	{:else if workspace.ready}
		{#if route.page === 'round' && shownRound}
			{#key shownRound.id}
				<RoundView {workspace} round={shownRound} starting={starting !== null} onexit={() => router.back('')} onnew={() => newRound(shownRound.kind, shownRound.level)} onagain={() => newRound(shownRound.kind, shownRound.level, shownRound.questions)} />
			{/key}
		{:else if route.page === 'stats'}
			<Stats data={workspace.data} onexit={() => router.back('')} />
		{:else if route.page === 'plan'}
			<Plan data={workspace.data} onexit={() => router.back('')} onlesson={(kind, lesson) => openLesson(kind, lesson, '#/plan')} />
		{:else if route.page === 'learn'}
			{@const kind = route.kind}
			<TopicPage data={workspace.data} {kind} onexit={() => router.back('')} onlesson={(lesson) => openLesson(kind, lesson, `#/learn/${kind}`)} />
		{:else if route.page === 'lesson'}
			{@const { kind, lesson } = route}
			{@const next = nextInCourse(kind, lesson)}
			{#key `${kind}/${lesson}`}
				<LessonView {workspace} {kind} {lesson} onexit={() => router.back(lessonFrom ?? `#/learn/${kind}`)} onnext={next ? () => nextLesson(next) : null} />
			{/key}
		{:else}
			<Home {workspace} {starting} onplay={(g) => go(`#/round/${g.id}`)} onnew={newRound} onlearn={(kind) => go(`#/learn/${kind}`)} onlesson={(kind, lesson) => openLesson(kind, lesson, '')} onplan={() => go('#/plan')} onstats={() => go('#/stats')} />
		{/if}
	{/if}
</main>

<!-- floating, so a message coming or going never shifts the page -->
<div class="notices" class:top={route.page === 'round' || route.page === 'lesson'}>
	{#if workspace.backupError}
		<p class="notice error" role="alert">
			<span>The backup file couldn't be written: {workspace.backupError} It's tried again with the next change.</span>
			<button class="dismiss" aria-label="Dismiss" title="Dismiss" onclick={() => (workspace.backupError = null)}>×</button>
		</p>
	{/if}
	{#if updates.available && settings.updates === 'ask' && !updateDismissed}
		<p class="notice" role="status">
			<span>New version available.</span>
			<button class="link" disabled={updates.busy} onclick={() => void updates.apply()}>{updates.updating ? 'Updating…' : 'Update'}</button>
			<button class="dismiss" aria-label="Dismiss" title="Dismiss" onclick={() => (updateDismissed = true)}>×</button>
		</p>
	{/if}
	{#each notices.list as n (n.id)}
		<p class="notice" class:error={n.error} role={n.error ? 'alert' : 'status'}>
			<span>{n.text}</span>
			{#if n.undo && workspace.undoLabel}<button class="link" onclick={undo}>Undo</button>{/if}
			<button class="dismiss" aria-label="Dismiss" title="Dismiss" onclick={() => notices.dismiss(n.id)}>×</button>
		</p>
	{/each}
</div>


{#if settingsOpen}
	<SettingsDialog
		{workspace}
		{sync}
		{busy}
		loadFailed={workspace.unreadable}
		onimport={() => {
			settingsOpen = false;
			importFile();
		}}
		onexport={() => {
			settingsOpen = false;
			exportFile();
		}}
		onundoimport={() => {
			settingsOpen = false;
			undoImport();
		}}
		onclear={() => {
			settingsOpen = false;
			const failed = workspace.unreadable;
			void run(async () => {
				await workspace.clear();
				// (nothing was started on data that couldn't be loaded: start again, on the cleared data)
				if (failed) location.reload();
				return 'Cleared the data on this device.';
			});
		}}
		onclose={() => (settingsOpen = false)}
	/>
{/if}


{#if candidate}
	<ImportDialog {candidate} onapply={applyImport} onclose={closeDialog} />
{/if}

<style>
	header {
		position: sticky;
		top: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		grid-template-areas: 'title tools';
		column-gap: 1.25rem;
		gap: 0.5rem;
		align-items: center;
		padding: max(0.75rem, env(safe-area-inset-top)) max(1rem, env(safe-area-inset-right)) 0.75rem max(1rem, env(safe-area-inset-left));
		background: var(--surface);
		border-bottom: 1px solid var(--border);
		z-index: 1;
	}
	.title {
		grid-area: title;
		display: flex;
		align-items: baseline;
		gap: 0.75rem;
		min-width: 0;
	}
	h1 {
		margin: 0;
		font-size: 1.25rem;
	}
	/* the app's icon beside its name (the favicon drawing: it reads at this size) */
	.logo {
		width: 1.75rem;
		height: 1.75rem;
		border-radius: 0.4rem;
		flex: none;
	}
	h1 a {
		color: inherit;
		text-decoration: none;
		display: flex;
		align-items: center;
		gap: 0.55rem;
	}
	.tools {
		grid-area: tools;
		justify-self: end;
		display: flex;
		gap: 0.4rem;
		align-items: center;
	}
	main {
		margin: 0 auto;
		padding: 0 env(safe-area-inset-right) max(1rem, env(safe-area-inset-bottom)) env(safe-area-inset-left);
	}
	.tab {
		border: none;
		border-radius: 0.5rem;
		background: none;
		color: var(--muted);
		min-height: var(--tap);
	}
	.tab.icon {
		min-width: var(--tap);
		display: grid;
		place-items: center;
	}
	/* (framed, so it's clear they can be clicked or tapped) */
	.tools .tab.icon {
		border: 1px solid var(--control-border);
		padding: 0;
	}
	@media (hover: hover) {
		.tools .tab.icon:hover {
			border-color: var(--accent);
			color: var(--text);
		}
	}
	.tab :global(svg) {
		width: 1.15rem;
		height: 1.15rem;
	}
	.link {
		border: none;
		background: none;
		color: var(--accent);
		font-weight: 600;
		min-height: 0;
		padding: 0 0.4rem;
	}
	.notice {
		margin: 0.75rem 0.75rem 0;
		padding: 0.5rem 0.75rem;
		border-radius: 0.5rem;
		background: var(--accent-soft);
	}
	.notice.error {
		background: none;
		border: 1px solid var(--negative);
		color: var(--negative);
	}
	.notices {
		position: fixed;
		z-index: 10;
		left: 50%;
		bottom: max(1rem, env(safe-area-inset-bottom));
		transform: translateX(-50%);
		width: min(36rem, calc(100vw - 1.5rem));
		display: grid;
		gap: 0.5rem;
		/* only the messages take clicks, not the space between them */
		pointer-events: none;
	}
	/* (over a practice round or lesson: over the app's header, so they cover neither the piano nor
	   the page's ‹ back button below the header) */
	.notices.top {
		bottom: auto;
		top: max(0.25rem, env(safe-area-inset-top));
	}
	.notices .notice {
		pointer-events: auto;
		margin: 0;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.5rem 0.5rem 0.5rem 0.9rem;
		background: var(--surface);
		border: 1px solid var(--border);
		box-shadow: 0 0.25rem 1rem rgb(0 0 0 / 0.18);
	}
	.notices .notice > span {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.notices .notice.error {
		border-color: var(--negative);
		background: var(--surface);
	}
	.dismiss {
		flex: none;
		min-height: 0;
		min-width: var(--tap);
		align-self: stretch;
		padding: 0 0.5rem;
		border: none;
		background: none;
		color: var(--muted);
		font-size: 1.2rem;
		line-height: 1.5;
	}
</style>
