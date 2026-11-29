/**
 * Three-way merge of two versions of the data that were changed independently (e.g. on the phone
 * and on a PC), relative to the last version both had in common.
 *
 * Games are matched by id. For every game:
 * - same on both sides            -> keep it
 * - changed on one side only      -> take that change (including adding or deleting it)
 * - changed differently on both   -> the later `edited` wins (a game is played on one device at a
 *                                    time, so its parts belong together); reported as a conflict
 * - deleted on one side, changed  -> keep the changed version; reported as a conflict
 *   on the other
 * Timestamps can tie: then a fixed order of the contents decides. So the merged data doesn't
 * depend on which device merges, and merging the result again with either side changes nothing.
 *
 * The preferences merge field by field like the settings (changed on one side -> that change; on
 * both -> the side edited later; without a base, a field that differs comes from the side edited
 * later); their `edited` is the later of both sides'.
 * A game kind's settings merge value by value: changed on one side only -> that change; changed
 * differently on both -> the side edited later. Their `edited` is the later of both sides'.
 * Completed lessons are only ever added: both sides' are combined (the earlier completion stays).
 *
 * Without a common base nothing counts as deleted: both versions are combined.
 * Inputs must be valid on their own (as produced by `parseClavile` or `edit.ts`).
 */
import { canonicalString, deepEqual } from './equal';
import { compareGames, compareLessons, compareSettings, EMPTY_DATA, lessonKey, type ClavileData, type Game, type GameSettings, type Lesson, type Preferences } from './model';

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
	readonly conflicts: { readonly games: readonly Conflict<Game>[] };
}

/** Positive if `a` wins: the later edit, else a fixed order of the contents */
function compareVersions(byTime: number, a: unknown, b: unknown): number {
	if (byTime !== 0) return byTime;
	return canonicalString(a) > canonicalString(b) ? 1 : -1;
}

function newerGame(a: Game, b: Game): Game {
	return compareVersions(a.edited - b.edited, a, b) > 0 ? a : b;
}

/** Games by id */
export function byId(games: readonly Game[]): Map<string, Game> {
	return new Map(games.map((g) => [g.id, g]));
}

function mergeGames(base: readonly Game[], ours: readonly Game[], theirs: readonly Game[]): { merged: Game[]; conflicts: Conflict<Game>[] } {
	// if one side didn't change anything, the other side is the result, exactly
	if (deepEqual(base, theirs)) return { merged: [...ours], conflicts: [] };
	if (deepEqual(base, ours)) return { merged: [...theirs], conflicts: [] };
	const [b, o, t] = [byId(base), byId(ours), byId(theirs)];
	const merged: Game[] = [];
	const conflicts: Conflict<Game>[] = [];
	for (const key of new Set([...o.keys(), ...t.keys()])) {
		const [bv, ov, tv] = [b.get(key), o.get(key), t.get(key)];
		let kept: Game | undefined;
		let reason: ConflictReason | undefined;
		if (deepEqual(ov, tv) || deepEqual(bv, tv)) kept = ov;
		else if (deepEqual(bv, ov)) kept = tv;
		else if (ov === undefined || tv === undefined) [kept, reason] = [(ov ?? tv)!, 'deleted-and-changed'];
		else [kept, reason] = [newerGame(ov, tv), 'changed-on-both-sides'];
		if (kept) merged.push(kept);
		if (reason) conflicts.push({ reason, key, base: bv, ours: ov, theirs: tv, kept: kept! });
	}
	return { merged, conflicts };
}

/** One kind's settings merged value by value (see the header); either side may have none (the defaults) */
function mergeSettingsOf(base: GameSettings | undefined, ours: GameSettings | undefined, theirs: GameSettings | undefined): GameSettings | undefined {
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
	return { kind: ours.kind, values, edited: Math.max(ours.edited, theirs.edited) as GameSettings['edited'] };
}

function mergeSettings(base: readonly GameSettings[], ours: readonly GameSettings[], theirs: readonly GameSettings[]): GameSettings[] {
	const find = (list: readonly GameSettings[], kind: string) => list.find((s) => s.kind === kind);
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

function mergeLessons(ours: readonly Lesson[], theirs: readonly Lesson[]): Lesson[] {
	const result = new Map<string, Lesson>();
	for (const l of [...ours, ...theirs]) {
		const known = result.get(lessonKey(l));
		if (!known || l.completed < known.completed) result.set(lessonKey(l), l);
	}
	return [...result.values()].sort(compareLessons);
}

/** Merges `ours` and `theirs`, which both derive from `base` (null if there is no common version yet). */
export function merge(base: ClavileData | null, ours: ClavileData, theirs: ClavileData): MergeResult {
	const games = mergeGames((base ?? EMPTY_DATA).games, ours.games, theirs.games);
	return {
		data: {
			preferences: mergePreferences(base?.preferences ?? null, ours.preferences, theirs.preferences),
			settings: mergeSettings((base ?? EMPTY_DATA).settings, ours.settings, theirs.settings),
			games: games.merged.sort(compareGames),
			lessons: mergeLessons(ours.lessons, theirs.lessons),
		},
		conflicts: { games: games.conflicts },
	};
}
