/**
 * Importing a file (manual restore, e.g. from a backup), platform-independent.
 *
 * An import only adds: rounds (and songs) the app doesn't have are added, ones with the same id are merged
 * (the later edit wins, as in `merge`), and deletions never carry over, since there is no common
 * base to tell a deletion from a round that was never there. Syncing between devices (which does
 * carry deletions) keeps a merge base per device instead.
 */
import type { SyncFormat } from 'keel/sync/types';
import { deepEqual } from './equal';
import { FORMAT_VERSION, parseClavile, serializeClavile } from './format';
import { byId, merge, type MergeResult } from './merge';
import { TOPICS } from '../course/catalog';
import { EMPTY_DATA, lessonKey, settingsOf, type ClavileData } from './model';

export interface ChangeCounts {
	readonly added: number;
	readonly changed: number;
	readonly deleted: number;
}

export interface ChangeSummary {
	readonly rounds: ChangeCounts;
	readonly songs: ChangeCounts;
	/** The topics whose settings changed */
	readonly settings: number;
	/** Lessons newly completed */
	readonly lessons: number;
	/** Whether the day or week start changed */
	readonly preferences: boolean;
}

/** What changed from `before` to `after` */
export function summarizeChanges(before: ClavileData | null, after: ClavileData): ChangeSummary {
	const b0 = before ?? EMPTY_DATA;
	const lessonKeys = new Set(b0.lessons.map(lessonKey));
	return {
		rounds: countChanges(b0.rounds, after.rounds),
		songs: countChanges(b0.songs, after.songs),
		settings: TOPICS.filter((g) => !deepEqual(settingsOf(b0, g.kind), settingsOf(after, g.kind))).length,
		lessons: after.lessons.filter((l) => !lessonKeys.has(lessonKey(l))).length,
		preferences: b0.preferences.dayStart !== after.preferences.dayStart || b0.preferences.weekStart !== after.preferences.weekStart,
	};
}

function countChanges<T extends { readonly id: string; readonly edited: number }>(before: readonly T[], after: readonly T[]): ChangeCounts {
	const [b, a] = [byId(before), byId(after)];
	return {
		added: [...a.keys()].filter((k) => !b.has(k)).length,
		changed: [...a].filter(([k, g]) => b.has(k) && !deepEqual(b.get(k), g)).length,
		deleted: [...b.keys()].filter((k) => !a.has(k)).length,
	};
}

export function totalChanges(summary: ChangeSummary): number {
	const [g, s] = [summary.rounds, summary.songs];
	return g.added + g.changed + g.deleted + s.added + s.changed + s.deleted + summary.settings + summary.lessons + (summary.preferences ? 1 : 0);
}

export interface ImportPlan {
	readonly merge: MergeResult;
	/** What the import changes in the working copy (nothing is ever deleted) */
	readonly changes: ChangeSummary;
	/** The working copy after applying the import */
	readonly next: ClavileData;
}

/** Plans importing a file's content (`theirs`) into the working copy; nothing is applied yet. */
export function planImport(working: ClavileData, theirs: ClavileData): ImportPlan {
	const result = merge(null, working, theirs);
	return { merge: result, changes: summarizeChanges(working, result.data), next: result.data };
}

/**
 * The data format as sync between devices needs it (keel/sync's `SyncFormat`; kept here, not in
 * `lib/sync.ts`, so Node-side tests can build a `PeerSession` with it). The version is sent in
 * `hello`: synced devices must have the same.
 */
export const syncFormat = {
	version: FORMAT_VERSION,
	parse: parseClavile,
	serialize: serializeClavile,
	merge: (base: ClavileData | null, ours: ClavileData, theirs: ClavileData) => {
		const r = merge(base, ours, theirs);
		return { data: r.data, conflicts: r.conflicts.rounds.length + r.conflicts.songs.length };
	},
	summarize: (before: ClavileData, after: ClavileData) => summarizeChanges(before, after),
	total: totalChanges,
} satisfies SyncFormat<ClavileData, ChangeSummary>;

/** What a sync brought in, in words, e.g. "Practice rounds: 1 added, 2 changed." ('' for nothing) */
export function describeChanges(changes: ChangeSummary): string {
	const describe = (c: ChangeCounts, what: string) => {
		const counts = [c.added && `${c.added} added`, c.changed && `${c.changed} changed`, c.deleted && `${c.deleted} removed`].filter(Boolean);
		return counts.length ? [`${what}: ${counts.join(', ')}.`] : [];
	};
	const lines = [...describe(changes.rounds, 'Practice rounds'), ...describe(changes.songs, 'Songs')];
	if (changes.settings) lines.push('Settings changed.');
	if (changes.preferences) lines.push('Day and week start changed.');
	if (changes.lessons) lines.push(`Lessons completed: ${changes.lessons}.`);
	return lines.join(' ');
}
