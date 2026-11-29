import { isLevel } from '../course/levels';
/**
 * Changes to the data, as pure functions (old data in, new data out). They keep the invariants the
 * file format and the merge rely on:
 * - new rounds get fresh random ids; lists stay sorted (`compareRounds`, `compareSettings`, `compareLessons`)
 * - `edited` is set on every change of a record, and only then; it never goes back (a device whose
 *   clock is behind still stamps its change as later than the version it changed)
 * - an operation that changes nothing returns the same `data` object
 * - invalid input throws `EditError` and changes nothing
 * `now` is passed in, so callers (and tests) control the timestamps.
 */
import { topicInfo, type TopicKind, type Level } from '../course/catalog';
import { isUtcSeconds, type UtcSeconds } from './dates';
import { newId, type Id } from './ids';
import { compareRounds, compareLessons, compareSettings, isCount, isDayStart, isLessonDone, isWeekStart, settingsOf, type ClavileData, type Round, type Preferences } from './model';

export class EditError extends Error {}

/** A timestamp for a change of a record last edited at `previous`: now, but never earlier */
function stamp(now: UtcSeconds, previous: UtcSeconds | null): UtcSeconds {
	return previous !== null && previous >= now ? ((previous + 1) as UtcSeconds) : now;
}

export interface NewRound {
	readonly kind: TopicKind;
	readonly level: Level;
	readonly questions: string;
	readonly progress: string;
}

/** Adds a round; returns the data and the new round's id */
export function addRound(data: ClavileData, round: NewRound, now: UtcSeconds): { data: ClavileData; id: Id } {
	const info = topicInfo(round.kind);
	// (any points value: Play again keeps a round's points even if the table has changed since)
	if (!isLevel(round.level)) throw new EditError(`Unknown level ${round.level}`);
	if (!info.isValidQuestions(round.questions) || !info.isValidProgress(round.progress, round.questions)) throw new EditError('Invalid questions');
	const id = newId(new Set(data.rounds.map((g) => g.id)));
	// (field by field: whatever else the caller's object carries stays out of the data)
	const added: Round = { id, kind: round.kind, level: round.level, questions: round.questions, progress: round.progress, hints: 0, started: now, finished: null, edited: now };
	return { data: { ...data, rounds: [...data.rounds, added].sort(compareRounds) }, id };
}

export type RoundChanges = Partial<Pick<Round, 'progress' | 'hints' | 'finished'>>;

/** Changes a round's progress, hints or finish */
export function updateRound(data: ClavileData, id: Id, changes: RoundChanges, now: UtcSeconds): ClavileData {
	const index = data.rounds.findIndex((g) => g.id === id);
	if (index === -1) throw new EditError('This round no longer exists.');
	const round = data.rounds[index]!;
	const next: Round = { ...round, progress: changes.progress ?? round.progress, hints: changes.hints ?? round.hints, finished: changes.finished === undefined ? round.finished : changes.finished };
	if (next.progress === round.progress && next.hints === round.hints && next.finished === round.finished) return data;
	if (!isCount(next.hints)) throw new EditError('Invalid count');
	if (next.finished !== null && !isUtcSeconds(next.finished)) throw new EditError('Invalid time');
	if (!topicInfo(round.kind).isValidProgress(next.progress, round.questions)) throw new EditError('Invalid progress');
	const rounds = data.rounds.slice();
	rounds[index] = { ...next, edited: stamp(now, round.edited) };
	return { ...data, rounds };
}

export function deleteRound(data: ClavileData, id: Id): ClavileData {
	const rounds = data.rounds.filter((g) => g.id !== id);
	return rounds.length === data.rounds.length ? data : { ...data, rounds };
}

/** Sets one of a topic's settings */
export function setSetting(data: ClavileData, kind: TopicKind, key: string, value: string, now: UtcSeconds): ClavileData {
	const def = topicInfo(kind).settings.find((d) => d.key === key);
	if (!def || !def.options.some((o) => o.value === value)) throw new EditError(`Invalid setting ${key}: ${value}`);
	const values = settingsOf(data, kind);
	if (values[key] === value) return data;
	const previous = data.settings.find((s) => s.kind === kind);
	const changed = { kind, values: { ...values, [key]: value }, edited: stamp(now, previous?.edited ?? null) };
	return { ...data, settings: [...data.settings.filter((s) => s.kind !== kind), changed].sort(compareSettings) };
}

/** Marks a tutorial lesson as completed (the first time counts) */
export function completeLesson(data: ClavileData, kind: TopicKind, lesson: string, now: UtcSeconds): ClavileData {
	if (!topicInfo(kind).lessons.includes(lesson)) throw new EditError(`Unknown lesson ${lesson}`);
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
