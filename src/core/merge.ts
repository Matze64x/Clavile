/**
 * Three-way merge of two versions of the data that were changed independently (e.g. on the phone
 * and on a PC), relative to the last version both had in common.
 *
 * Rounds are matched by id. For every round:
 * - same on both sides            -> keep it
 * - changed on one side only      -> take that change (including adding or deleting it)
 * - changed differently on both   -> the later `edited` wins (a round is played on one device at a
 *                                    time, so its parts belong together); reported as a conflict
 * - deleted on one side, changed  -> keep the changed version; reported as a conflict
 *   on the other
 * Timestamps can tie: then a fixed order of the contents decides. So the merged data doesn't
 * depend on which device merges, and merging the result again with either side changes nothing.
 *
 * The preferences merge field by field like the settings (changed on one side -> that change; on
 * both -> the side edited later; without a base, a field that differs comes from the side edited
 * later); their `edited` is the later of both sides'.
 * A topic's settings merge value by value: changed on one side only -> that change; changed
 * differently on both -> the side edited later. Their `edited` is the later of both sides'.
 * Songs merge like rounds, matched by id (a song edited on two devices before they synced: the
 * later edit wins as a whole, reported as a conflict).
 * Completed lessons are only ever added: both sides' are combined (the earlier completion stays).
 *
 * Without a common base nothing counts as deleted: both versions are combined.
 * Inputs must be valid on their own (as produced by `parseClavile` or `edit.ts`).
 */
import { canonicalString, deepEqual } from './equal';
import { compareRounds, compareLessons, compareSettings, compareSongs, EMPTY_DATA, lessonKey, type ClavileData, type Round, type Song, type TopicSettings, type CompletedLesson, type Preferences } from './model';

export type ConflictReason = 'changed-on-both-sides' | 'deleted-and-changed';

export interface Conflict<T> {
	readonly reason: ConflictReason;
	readonly key: string;
	/** The versions; `undefined` where it doesn't exist (not yet, or deleted) */
	readonly base: T | undefined;
	readonly ours: T | undefined;
	readonly theirs: T | undefined;
	/** The version in the result */
	readonly kept: T;
}

export interface MergeResult {
	readonly data: ClavileData;
	readonly conflicts: { readonly rounds: readonly Conflict<Round>[]; readonly songs: readonly Conflict<Song>[] };
}

/** Positive if `a` wins: the later edit, else a fixed order of the contents */
function compareVersions(byTime: number, a: unknown, b: unknown): number {
	if (byTime !== 0) return byTime;
	return canonicalString(a) > canonicalString(b) ? 1 : -1;
}

/** A record matched by id, whose parts belong together (a round, a song) */
interface Record {
	readonly id: string;
	readonly edited: number;
}

function newer<T extends Record>(a: T, b: T): T {
	return compareVersions(a.edited - b.edited, a, b) > 0 ? a : b;
}

/** Records by id */
export function byId<T extends Record>(records: readonly T[]): Map<string, T> {
	return new Map(records.map((g) => [g.id, g]));
}

function mergeRecords<T extends Record>(base: readonly T[], ours: readonly T[], theirs: readonly T[]): { merged: T[]; conflicts: Conflict<T>[] } {
	// if one side didn't change anything, the other side is the result, exactly
	if (deepEqual(base, theirs)) return { merged: [...ours], conflicts: [] };
	if (deepEqual(base, ours)) return { merged: [...theirs], conflicts: [] };
	const [b, o, t] = [byId(base), byId(ours), byId(theirs)];
	const merged: T[] = [];
	const conflicts: Conflict<T>[] = [];
	for (const key of new Set([...o.keys(), ...t.keys()])) {
		const [bv, ov, tv] = [b.get(key), o.get(key), t.get(key)];
		let kept: T | undefined;
		let reason: ConflictReason | undefined;
		if (deepEqual(ov, tv) || deepEqual(bv, tv)) kept = ov;
		else if (deepEqual(bv, ov)) kept = tv;
		else if (ov === undefined || tv === undefined) [kept, reason] = [(ov ?? tv)!, 'deleted-and-changed'];
		else [kept, reason] = [newer(ov, tv), 'changed-on-both-sides'];
		if (kept) merged.push(kept);
		if (reason) conflicts.push({ reason, key, base: bv, ours: ov, theirs: tv, kept: kept! });
	}
	return { merged, conflicts };
}

/** One kind's settings merged value by value (see the header); either side may have none (the defaults) */
function mergeSettingsOf(base: TopicSettings | undefined, ours: TopicSettings | undefined, theirs: TopicSettings | undefined): TopicSettings | undefined {
	if (!ours || !theirs) return ours ?? theirs;
	if (deepEqual(ours, theirs)) return ours;
	const byTime = ours.edited - theirs.edited;
	const keys = [...new Set([...Object.keys(ours.values), ...Object.keys(theirs.values)])].sort();
	const values = Object.fromEntries(
		keys.map((key) => {
			const [o, t, b] = [ours.values[key]!, theirs.values[key]!, base?.values[key]];
			if (o === t || t === b) return [key, o];
			if (o === b) return [key, t];
			return [key, compareVersions(byTime, o, t) > 0 ? o : t];
		}),
	);
	return { kind: ours.kind, values, edited: Math.max(ours.edited, theirs.edited) as TopicSettings['edited'] };
}

function mergeSettings(base: readonly TopicSettings[], ours: readonly TopicSettings[], theirs: readonly TopicSettings[]): TopicSettings[] {
	const find = (list: readonly TopicSettings[], kind: string) => list.find((s) => s.kind === kind);
	const kinds = new Set([...ours, ...theirs].map((s) => s.kind));
	return [...kinds].map((k) => mergeSettingsOf(find(base, k), find(ours, k), find(theirs, k))!).sort(compareSettings);
}

function mergePreferences(base: Preferences | null, ours: Preferences, theirs: Preferences): Preferences {
	// (never edited counts as the earliest)
	const byTime = (ours.edited ?? -Infinity) - (theirs.edited ?? -Infinity);
	const field = <T>(o: T, t: T, b: T | undefined): T => {
		if (o === t) return o;
		if (base && o === b) return t;
		if (base && t === b) return o;
		return compareVersions(Number.isNaN(byTime) ? 0 : byTime, o, t) > 0 ? o : t;
	};
	const edited = ours.edited === null ? theirs.edited : theirs.edited === null ? ours.edited : (Math.max(ours.edited, theirs.edited) as Preferences['edited']);
	return { dayStart: field(ours.dayStart, theirs.dayStart, base?.dayStart), weekStart: field(ours.weekStart, theirs.weekStart, base?.weekStart), edited };
}

function mergeLessons(ours: readonly CompletedLesson[], theirs: readonly CompletedLesson[]): CompletedLesson[] {
	const result = new Map<string, CompletedLesson>();
	for (const l of [...ours, ...theirs]) {
		const known = result.get(lessonKey(l));
		if (!known || l.completed < known.completed) result.set(lessonKey(l), l);
	}
	return [...result.values()].sort(compareLessons);
}

/** Merges `ours` and `theirs`, which both derive from `base` (null if there is no common version yet). */
export function merge(base: ClavileData | null, ours: ClavileData, theirs: ClavileData): MergeResult {
	const rounds = mergeRecords((base ?? EMPTY_DATA).rounds, ours.rounds, theirs.rounds);
	const songs = mergeRecords((base ?? EMPTY_DATA).songs, ours.songs, theirs.songs);
	return {
		data: {
			preferences: mergePreferences(base?.preferences ?? null, ours.preferences, theirs.preferences),
			settings: mergeSettings((base ?? EMPTY_DATA).settings, ours.settings, theirs.settings),
			rounds: rounds.merged.sort(compareRounds),
			lessons: mergeLessons(ours.lessons, theirs.lessons),
			songs: songs.merged.sort(compareSongs),
		},
		conflicts: { rounds: rounds.conflicts, songs: songs.conflicts },
	};
}
