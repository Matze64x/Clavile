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
	import { AppHeader, errorMessage, NoticeMessage, Notices, notices, ShortcutHelp, shortcuts, UndoImportNotice, type Shortcut } from 'keel/ui';
	import { log } from 'keel/log';
	import { NoProfile } from 'keel/settings';
	import Stats from './lib/stats/Stats.svelte';
	import { router } from './lib/router.svelte';
	import LessonView from './lib/screens/LessonView.svelte';
	import RoundView from './lib/screens/RoundView.svelte';
	import TopicPage from './lib/screens/TopicPage.svelte';
	import { clock } from './lib/clock.svelte';
	import Home from './lib/Home.svelte';
	import ImportDialog from './lib/ImportDialog.svelte';
	import SettingsDialog from './lib/SettingsDialog.svelte';
	import { Workspace, type ImportCandidate } from './lib/workspace.svelte';
	import { SyncManager, SyncSwitch } from 'keel/sync';
	import { makeSync, SYNC_NAMES } from './lib/sync';
	import { updates } from './lib/updates.svelte';
	import { keelSettings } from './lib/keel-settings.svelte';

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
	type Section = 'learn' | 'songs' | 'stats';
	const TABS = [
		{ id: 'learn', label: 'Learn', keys: 'g l' },
		{ id: 'songs', label: 'Songs', keys: 'g m' },
		{ id: 'stats', label: 'Stats', keys: 'g s' },
	] as const;
	function openTab(tab: Section) {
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

	const sync = makeSync(workspace, updates);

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

	/** Where a screen below a tab goes back to (its ‹), or null for a tab's start page */
	function goBack(): boolean {
		const r = route;
		if (r.page === 'round' || r.page === 'plan' || r.page === 'learn') router.back('');
		else if (r.page === 'lesson') router.back(lessonFrom ?? `#/learn/${r.kind}`);
		else if (r.page === 'song' && !r.edit) router.back('#/songs');
		else return false;
		return true;
	}
	/** The song editor has its own undo (its notes) and Escape (select nothing) */
	const inEditor = () => route.page === 'song' && route.edit;

	// the app's keyboard shortcuts, the same in every app (Keel's "shared look and flows")
	$effect(() => {
		const general = 'General';
		const list: Shortcut[] = [
			{ keys: ['?'], description: 'Show the keyboard shortcuts', group: general, run: () => (shortcuts.helpOpen = true) },
			{ keys: ['Mod+,'], description: 'Settings', group: general, run: () => (settingsOpen = true) },
			...TABS.map((t): Shortcut => ({ keys: [t.keys], description: `${t.label} tab`, group: general, run: () => openTab(t.id) })),
			{ keys: ['Escape'], description: 'Back', group: general, when: () => !inEditor() && goBackable(), run: () => void goBack() },
			{ keys: ['Mod+z'], description: 'Undo', group: general, when: () => !inEditor() && !busy, run: undo },
			{ keys: ['Mod+Shift+z', 'Mod+y'], description: 'Redo', group: general, when: () => !inEditor() && !busy, run: redo },
			{ keys: ['Mod+o'], description: 'Import a file', group: general, when: () => !busy, run: importFile },
			{ keys: ['Mod+s'], description: 'Export to a file', group: general, when: () => !busy && !noProfile, run: exportFile },
			{ keys: ['n'], description: 'New song', group: 'Songs', when: () => route.page === 'songs' && !busy && !noProfile, run: () => newSong(false) },
		];
		return shortcuts.add(list);
	});
	const goBackable = () => ['round', 'plan', 'learn', 'lesson'].includes(route.page) || (route.page === 'song' && !route.edit);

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

	function redo() {
		void run(async () => {
			const label = await workspace.redo();
			return label ? `Redone: ${label}` : 'Nothing to redo.';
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
				candidate = await workspace.planImportFile(file.name, await file.text());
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

	function applyImport(name: 'here' | 'file') {
		const chosen = candidate;
		closeDialog();
		if (chosen?.ok) {
			void run(async () => {
				await workspace.applyImport(chosen, { name });
				// (the banner says so and offers Undo import: UndoImportNotice)
				return null;
			});
		}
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
	/** No profile yet (a new install), or every profile was deleted: data is always in a profile (Keel 3141f9a) */
	const noProfile = $derived(workspace.ready && !workspace.hasProfile);
</script>

<!-- iOS grays out files for a strict filter on some versions, so text files are allowed too -->
<input type="file" accept=".json,application/json,text/plain" hidden bind:this={fileInput} onchange={onFileChosen} />

<input type="file" accept={MIDI_ACCEPT} hidden bind:this={midiInput} onchange={onMidiChosen} />

<AppHeader
	title="Clavile"
	tabs={TABS}
	current={section}
	ontab={(id) => openTab(id as Section)}
	focus={route.page === 'round' || route.page === 'lesson'}
	onhelp={() => (shortcuts.helpOpen = true)}
	onsettings={() => (settingsOpen = true)}
	settingsKeys="Mod+,"
	bind:height={headerHeight}
>
	{#snippet tools()}<SyncSwitch {sync} />{/snippet}
</AppHeader>

<!-- (pages that fit the screen, like a round, size themselves by the header's height) -->
<main style:--header-height={`${headerHeight}px`}>
	{#if loadError}
		<p class="notice error" role="alert">Your data can't be loaded: {loadError}{workspace.unreadable ? ' To start over, clear it in Settings.' : ''}</p>
	{:else if workspace.ready}
		{#if noProfile}
			<NoProfile {workspace} onimport={importFile} />
		{:else if route.page === 'round' && shownRound}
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
	<UndoImportNotice {workspace} />
	{#if workspace.backupError}
		<NoticeMessage error ondismiss={() => (workspace.backupError = null)}>The backup file couldn't be written: {workspace.backupError} It's tried again with the next change.</NoticeMessage>
	{/if}
	{#if updates.available && !updates.manual && keelSettings.updates === 'ask' && !updateDismissed}
		<NoticeMessage error={!!updates.failure} ondismiss={() => (updateDismissed = true)}>
			New version available.{#if updates.failure}{' '}{updates.failure}{/if}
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
	main {
		margin: 0 auto;
		padding: 0 env(safe-area-inset-right) max(1rem, env(safe-area-inset-bottom)) env(safe-area-inset-left);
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
