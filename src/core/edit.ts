import { isLevel } from '../games/levels';
/**
 * Changes to the data, as pure functions (old data in, new data out). They keep the invariants the
 * file format and the merge rely on:
 * - new games get fresh random ids; lists stay sorted (`compareGames`, `compareSettings`, `compareLessons`)
 * - `edited` is set on every change of a record, and only then; it never goes back (a device whose
 *   clock is behind still stamps its change as later than the version it changed)
 * - an operation that changes nothing returns the same `data` object
 * - invalid input throws `EditError` and changes nothing
 * `now` is passed in, so callers (and tests) control the timestamps.
 */
import { gameInfo, type GameKind, type Level } from '../games/catalog';
import { isUtcSeconds, type UtcSeconds } from './dates';
import { newId, type Id } from './ids';
import { compareGames, compareLessons, compareSettings, isCount, isDayStart, isLessonDone, isWeekStart, settingsOf, type ClavileData, type Game, type Preferences } from './model';

export class EditError extends Error {}

/** A timestamp for a change of a record last edited at `previous`: now, but never earlier */
function stamp(now: UtcSeconds, previous: UtcSeconds | null): UtcSeconds {
	return previous !== null && previous >= now ? ((previous + 1) as UtcSeconds) : now;
}

export interface NewGame {
	readonly kind: GameKind;
	readonly level: Level;
	readonly puzzle: string;
	readonly progress: string;
}

/** Adds a game; returns the data and the new game's id */
export function addGame(data: ClavileData, game: NewGame, now: UtcSeconds): { data: ClavileData; id: Id } {
	const info = gameInfo(game.kind);
	// (any points value: Play again keeps a game's points even if the table has changed since)
	if (!isLevel(game.level)) throw new EditError(`Unknown level ${game.level}`);
	if (!info.isValidPuzzle(game.puzzle) || !info.isValidProgress(game.progress, game.puzzle)) throw new EditError('Invalid puzzle');
	const id = newId(new Set(data.games.map((g) => g.id)));
	// (field by field: whatever else the caller's object carries stays out of the data)
	const added: Game = { id, kind: game.kind, level: game.level, puzzle: game.puzzle, progress: game.progress, hints: 0, started: now, finished: null, edited: now };
	return { data: { ...data, games: [...data.games, added].sort(compareGames) }, id };
}

export type GameChanges = Partial<Pick<Game, 'progress' | 'hints' | 'finished'>>;

/** Changes a game's progress, hints or finish */
export function updateGame(data: ClavileData, id: Id, changes: GameChanges, now: UtcSeconds): ClavileData {
	const index = data.games.findIndex((g) => g.id === id);
	if (index === -1) throw new EditError('This game no longer exists.');
	const game = data.games[index]!;
	const next: Game = { ...game, progress: changes.progress ?? game.progress, hints: changes.hints ?? game.hints, finished: changes.finished === undefined ? game.finished : changes.finished };
	if (next.progress === game.progress && next.hints === game.hints && next.finished === game.finished) return data;
	if (!isCount(next.hints)) throw new EditError('Invalid count');
	if (next.finished !== null && !isUtcSeconds(next.finished)) throw new EditError('Invalid time');
	if (!gameInfo(game.kind).isValidProgress(next.progress, game.puzzle)) throw new EditError('Invalid progress');
	const games = data.games.slice();
	games[index] = { ...next, edited: stamp(now, game.edited) };
	return { ...data, games };
}

export function deleteGame(data: ClavileData, id: Id): ClavileData {
	const games = data.games.filter((g) => g.id !== id);
	return games.length === data.games.length ? data : { ...data, games };
}

/** Sets one of a game kind's settings */
export function setSetting(data: ClavileData, kind: GameKind, key: string, value: string, now: UtcSeconds): ClavileData {
	const def = gameInfo(kind).settings.find((d) => d.key === key);
	if (!def || !def.options.some((o) => o.value === value)) throw new EditError(`Invalid setting ${key}: ${value}`);
	const values = settingsOf(data, kind);
	if (values[key] === value) return data;
	const previous = data.settings.find((s) => s.kind === kind);
	const changed = { kind, values: { ...values, [key]: value }, edited: stamp(now, previous?.edited ?? null) };
	return { ...data, settings: [...data.settings.filter((s) => s.kind !== kind), changed].sort(compareSettings) };
}

/** Marks a tutorial lesson as completed (the first time counts) */
export function completeLesson(data: ClavileData, kind: GameKind, lesson: string, now: UtcSeconds): ClavileData {
	if (!gameInfo(kind).lessons.includes(lesson)) throw new EditError(`Unknown lesson ${lesson}`);
	if (isLessonDone(data, kind, lesson)) return data;
	return { ...data, lessons: [...data.lessons, { kind, lesson, completed: now }].sort(compareLessons) };
}

/** Changes when a day starts and/or on which day a week starts */
export function setPreferences(data: ClavileData, changes: Partial<Pick<Preferences, 'dayStart' | 'weekStart'>>, now: UtcSeconds): ClavileData {
	const p = data.preferences;
	const next = { ...p, ...changes };
	if (!isDayStart(next.dayStart) || !isWeekStart(next.weekStart)) throw new EditError('Invalid preferences');
	if (next.dayStart === p.dayStart && next.weekStart === p.weekStart) return data;
	return { ...data, preferences: { ...next, edited: stamp(now, p.edited) } };
}
