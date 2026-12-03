<script lang="ts">
	import { Random } from './course/random';
	import { untrack } from 'svelte';
	import { addRound, addSong, courseStepAfter, currentRound, deleteRound, makeReview, nextCourseStep, nowUtcSeconds, syncFormat, type Id } from './core';
	import { DEFAULT_METER, DEFAULT_TEMPO } from './songs/song';
	import { EXAMPLE_SONG } from './songs/example';
	import SongsPage from './lib/songs/SongsPage.svelte';
	import SongPlay from './lib/songs/SongPlay.svelte';
	import SongEditor from './lib/songs/SongEditor.svelte';
	import { chooseMidi, importReport, MIDI_ACCEPT } from './lib/songs/midi-files';
	import { songTitle } from './lib/songs/display';
	import { MidiError, midiToSong, type MidiImport } from './songs/midi';
	import { topicInfo, type TopicKind, type Level } from './course/catalog';
	import type { CourseStep } from './course/plan';
	import Plan from './lib/screens/Plan.svelte';
	import { errorMessage, NoticeMessage, Notices, notices, ShortcutHelp, shortcuts } from 'keel/ui';
	import { log } from 'keel/log';
	import Stats from './lib/stats/Stats.svelte';
	import { router } from './lib/router.svelte';
	import LessonView from './lib/screens/LessonView.svelte';
	import RoundView from './lib/screens/RoundView.svelte';
	import TopicPage from './lib/screens/TopicPage.svelte';
	import { clock } from './lib/clock.svelte';
	import Home from './lib/Home.svelte';
	import ImportDialog from './lib/ImportDialog.svelte';
	import SettingsDialog from './lib/SettingsDialog.svelte';
	import GearIcon from './lib/ui/GearIcon.svelte';
	import { Workspace, type ImportCandidate } from './lib/workspace.svelte';
	import { SyncManager, SyncSwitch } from 'keel/sync';
	import { makeSync, SYNC_NAMES } from './lib/sync';
	import { settings } from './lib/settings.svelte';
	import { updates } from './lib/updates.svelte';

	// ---------------------------------------------------------------- pages (see router.svelte.ts)

	const route = $derived(router.route);
	$effect(() => router.start());
	const go = (hash: string) => router.go(hash);
	/** The header's tabs: learning (the course and topics), the songs and the statistics */
	const section = $derived(route.page === 'songs' || route.page === 'song' ? 'songs' : route.page === 'stats' ? 'stats' : 'learn');
	/**
	 * A tab opens fresh, at its start page (user 2026-12-02): switching to it, and tapping it again
	 * while it's open (from a page deeper in, back to the start; at the start, up to the top).
	 */
	function openTab(tab: 'learn' | 'songs' | 'stats') {
		const start = tab === 'learn' ? 'home' : tab;
		if (route.page === start) window.scrollTo({ top: 0, behavior: 'smooth' });
		else if (tab === 'learn') router.home();
		else go(`#/${tab}`);
	}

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

	/**
	 * Takes a step of the course: a lesson opens; practice continues the topic's unfinished round if
	 * it's at that level, else starts one. From a lesson or a round, it takes that page's place.
	 */
	function takeStep(step: CourseStep) {
		const here = route.page === 'lesson' || route.page === 'round';
		if (step.type === 'lesson') {
			if (route.page === 'lesson') nextLesson(step);
			else if (route.page === 'round') {
				lessonFrom = '';
				router.replace(`#/learn/${step.kind}/${step.lesson}`);
			} else openLesson(step.kind, step.lesson, route.page === 'learn' ? `#/learn/${step.kind}` : route.page === 'plan' ? '#/plan' : '');
			return;
		}
		const unfinished = currentRound(workspace.data, step.kind);
		if (unfinished?.level !== step.level) newRound(step.kind, step.level);
		else if (here) router.replace(`#/round/${unfinished.id}`);
		else go(`#/round/${unfinished.id}`);
	}

	const workspace = new Workspace();

	// "today" follows the data's day start (shared by all synced devices)
	$effect(() => {
		clock.dayStart = workspace.data.preferences.dayStart;
	});

	const sync = makeSync(workspace);

	// end-to-end tests reach the app and drive the sync through this (dev builds only; removed from
	// production builds)
	if (import.meta.env.DEV || import.meta.env.VITE_E2E) Object.assign(window, { __clavileTest: { log, workspace, SyncManager, notices, sync, format: syncFormat, names: SYNC_NAMES } });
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
		// ("Update" restarts the desktop app without its close handler: the backup is written first)
		const stop = updates.start(() => workspace.settled().then(() => workspace.flushBackup()));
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
				// (a review is made from the data: what's most due, worth its levels' average)
				const review = replay === undefined && kind === 'review' ? makeReview(workspace.data, nowUtcSeconds(), new Random(Random.seed())) : null;
				if (replay === undefined && kind === 'review' && !review) return 'A review asks what you have learned: take a lesson first.';
				if (review) level = review.level;
				const questions = replay !== undefined ? { questions: replay, progress: info.startProgress(replay) } : review ? { questions: review.questions, progress: '' } : info.generate(level, Random.seed());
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
					if (from.page === 'round' || from.page === 'lesson') router.replace(`#/round/${id}`);
					else go(`#/round/${id}`);
				}
				if (replaced) notices.info('The unfinished round was discarded.', true);
				return null;
			} finally {
				starting = null;
			}
		});
	}

	// ---------------------------------------------------------------- songs

	const shownSong = $derived(route.page === 'song' ? workspace.data.songs.find((s) => s.id === (route as { id: Id }).id) : undefined);
	// a song that isn't there (deleted, or an old link): back to the songs
	$effect(() => {
		if (workspace.ready && route.page === 'song' && !shownSong) router.replace('#/songs');
	});

	/** Adds a song (empty, or the example) and opens it: the empty one in the editor */
	function newSong(example: boolean) {
		void run(async () => {
			let id: Id | null = null;
			await workspace.edit(example ? 'Add the example song' : 'New song', (d, now) => {
				const added = addSong(d, example ? EXAMPLE_SONG : { title: '', tempo: DEFAULT_TEMPO, meter: DEFAULT_METER, notes: [] }, now);
				id = added.id;
				return added.data;
			});
			go(example ? `#/song/${id}` : `#/song/${id}/edit`);
			return null;
		});
	}

	// pages' keyboard shortcuts (the song editor's and the play-along's; the help lists them)
	$effect(() => {
		window.addEventListener('keydown', shortcuts.handle);
		return () => window.removeEventListener('keydown', shortcuts.handle);
	});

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

	let midiInput: HTMLInputElement;

	function onMidiChosen() {
		const file = midiInput.files?.[0];
		midiInput.value = '';
		if (file) void file.arrayBuffer().then((buffer) => importMidi(file.name, new Uint8Array(buffer)), (e: unknown) => notices.error(`Can’t read the file: ${errorMessage(e)}`));
	}

	/** Songs from MIDI files: chosen with the file input in the browser, with a dialog in the desktop app */
	function chooseMidiFile() {
		if (!workspace.isDesktop) return midiInput.click();
		void run(async () => {
			const chosen = await chooseMidi();
			if (chosen) importMidi(chosen.name, chosen.bytes);
			return null;
		});
	}

	/** Adds the song a MIDI file holds and opens it to play along */
	function importMidi(fileName: string, bytes: Uint8Array) {
		let song: MidiImport;
		try {
			song = midiToSong(bytes, fileName);
		} catch (e) {
			notices.error(e instanceof MidiError ? e.message : `Can’t read the file: ${errorMessage(e)}`);
			return;
		}
		void run(async () => {
			let id: Id | null = null;
			await workspace.edit('Import a MIDI file', (d, now) => {
				const added = addSong(d, song, now);
				id = added.id;
				return added.data;
			});
			go(`#/song/${id}`);
			return importReport(song, songTitle(song));
		});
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

<!-- iOS grays out files for a strict filter on some versions, so text files are allowed too -->
<input type="file" accept=".json,application/json,text/plain" hidden bind:this={fileInput} onchange={onFileChosen} />

<input type="file" accept={MIDI_ACCEPT} hidden bind:this={midiInput} onchange={onMidiChosen} />

<header bind:offsetHeight={headerHeight} class:focus={route.page === 'round' || route.page === 'lesson'}>
	<div class="title">
		<h1><a href="#/" onclick={(e) => (e.preventDefault(), openTab('learn'))}>Clavile</a></h1>
	</div>
	<nav aria-label="Sections">
		<button class="tab" aria-current={section === 'learn' ? 'page' : undefined} onclick={() => openTab('learn')}>Learn</button>
		<button class="tab" aria-current={section === 'songs' ? 'page' : undefined} onclick={() => openTab('songs')}>Songs</button>
		<button class="tab" aria-current={section === 'stats' ? 'page' : undefined} onclick={() => openTab('stats')}>Stats</button>
	</nav>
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
				{@const after = nextCourseStep(workspace.data)}
				<RoundView
					{workspace}
					round={shownRound}
					starting={starting !== null}
					onexit={() => router.back('')}
					onnew={() => newRound(shownRound.kind, shownRound.level)}
					onagain={() => newRound(shownRound.kind, shownRound.level, shownRound.questions)}
					oncourse={after ? () => takeStep(after) : null}
					onlesson={(lesson) => takeStep({ type: 'lesson', kind: shownRound.kind, lesson })}
				/>
			{/key}
		{:else if route.page === 'song' && shownSong}
			{#key `${shownSong.id}/${route.edit}`}
				{#if route.edit}
					<SongEditor {workspace} song={shownSong} onexit={() => router.back('#/songs')} onplay={() => go(`#/song/${shownSong.id}`)} />
				{:else}
					<SongPlay song={shownSong} onexit={() => router.back('#/songs')} onedit={() => go(`#/song/${shownSong.id}/edit`)} />
				{/if}
			{/key}
		{:else if route.page === 'songs'}
			<SongsPage songs={workspace.data.songs} busy={busy} onplay={(s) => go(`#/song/${s.id}`)} onedit={(s) => go(`#/song/${s.id}/edit`)} onnew={() => newSong(false)} onexample={() => newSong(true)} onimport={chooseMidiFile} />
		{:else if route.page === 'stats'}
			<Stats data={workspace.data} />
		{:else if route.page === 'plan'}
			<Plan data={workspace.data} onexit={() => router.back('')} onstep={takeStep} />
		{:else if route.page === 'learn'}
			{@const kind = route.kind}
			<TopicPage data={workspace.data} {kind} onexit={() => router.back('')} onstep={takeStep} />
		{:else if route.page === 'lesson'}
			{@const { kind, lesson } = route}
			{@const next = courseStepAfter(workspace.data, { type: 'lesson', kind, lesson })}
			{#key `${kind}/${lesson}`}
				<LessonView {workspace} {kind} {lesson} onexit={() => router.back(lessonFrom ?? `#/learn/${kind}`)} onnext={next ? { label: next.type === 'lesson' ? 'Next lesson' : next.kind === kind ? 'Practice it' : 'Practice', go: () => takeStep(next) } : null} />
			{/key}
		{:else}
			<Home {workspace} {starting} onplay={(g) => go(`#/round/${g.id}`)} onnew={newRound} onlearn={(kind) => go(`#/learn/${kind}`)} onstep={takeStep} onplan={() => go('#/plan')} onstats={() => go('#/stats')} />
		{/if}
	{/if}
</main>

<!-- (over a practice round or lesson: over the app's header, so they cover neither the piano nor the
     page's ‹ back button below the header) -->
<Notices position={route.page === 'round' || route.page === 'lesson' ? 'top' : 'bottom'} undo={{ available: !!workspace.undoLabel, run: undo }}>
	{#if workspace.backupError}
		<NoticeMessage error ondismiss={() => (workspace.backupError = null)}>The backup file couldn't be written: {workspace.backupError} It's tried again with the next change.</NoticeMessage>
	{/if}
	{#if updates.available && !updates.manual && settings.updates === 'ask' && !updateDismissed}
		<NoticeMessage ondismiss={() => (updateDismissed = true)}>
			New version available.
			{#snippet actions()}
				<button class="link" disabled={updates.busy} onclick={() => void updates.apply()}>{updates.updating ? 'Updating…' : 'Update'}</button>
			{/snippet}
		</NoticeMessage>
	{/if}
</Notices>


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


{#if shortcuts.helpOpen}
	<ShortcutHelp onclose={() => (shortcuts.helpOpen = false)} />
{/if}

{#if candidate}
	<ImportDialog {candidate} onapply={applyImport} onclose={closeDialog} />
{/if}

<style>
	header {
		position: sticky;
		top: 0;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		grid-template-areas: 'title nav tools';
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
	h1 a {
		color: inherit;
		text-decoration: none;
	}
	nav {
		grid-area: nav;
		display: flex;
		gap: 0.25rem;
	}
	nav .tab {
		padding: 0.4rem 0.75rem;
	}
	.tab[aria-current='page'] {
		color: var(--text);
		background: var(--accent-soft);
		font-weight: 600;
	}
	/* phones (as CashGuard): the tools go next to the name, the tabs in a row of their own below */
	@media (max-width: 40rem) {
		header {
			grid-template-columns: minmax(0, 1fr) auto;
			grid-template-areas: 'title tools' 'nav nav';
		}
		/* (a round or lesson fits the screen: without the tabs' row it does on a 320×568 phone; their
		   ‹ leads back like the Learn tab would) */
		header.focus nav {
			display: none;
		}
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
	/* the in-page error (the data can't be loaded) */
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
</style>
