import { isLevel } from '../course/levels';
/**
 * Changes to the data, as pure functions (old data in, new data out). They keep the invariants the
 * file format and the merge rely on:
 * - new rounds and songs get fresh random ids; lists stay sorted (`compareRounds`, `compareSettings`,
 *   `compareLessons`, `compareSongs`)
 * - `edited` is set on every change of a record, and only then; it never goes back (a device whose
 *   clock is behind still stamps its change as later than the version it changed)
 * - an operation that changes nothing returns the same `data` object
 * - invalid input throws `EditError` and changes nothing
 * `now` is passed in, so callers (and tests) control the timestamps.
 */
import { topicInfo, type TopicKind, type Level } from '../course/catalog';
import { isUtcSeconds, type UtcSeconds } from './dates';
import { newId, type Id } from './ids';
import { compareRounds, compareLessons, compareSettings, compareSongs, isCount, isDayStart, isLessonDone, isWeekStart, settingsOf, type ClavileData, type Round, type Preferences, type Song } from './model';
import { deepEqual } from './equal';
import { isMeter, isSongNote, isTempo, MAX_NOTES, MAX_TITLE, normalizeNotes, type SongNote } from '../songs/song';
import type { TimeSignature } from '../music/rhythm';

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

export interface SongFields {
	readonly title: string;
	readonly tempo: number;
	readonly meter: TimeSignature;
	readonly notes: readonly SongNote[];
}

/** The fields checked and normalized (title trimmed, notes sorted without duplicates) */
function songFields(fields: SongFields): SongFields {
	const title = fields.title.trim();
	if (title.length > MAX_TITLE) throw new EditError(`A title can have at most ${MAX_TITLE} characters.`);
	if (!isTempo(fields.tempo)) throw new EditError('Invalid tempo');
	if (!isMeter(fields.meter)) throw new EditError('Invalid time signature');
	if (fields.notes.length > MAX_NOTES) throw new EditError(`A song can have at most ${MAX_NOTES} notes.`);
	if (!fields.notes.every((n) => isSongNote(n, fields.meter))) throw new EditError('Invalid note');
	const meter = { top: fields.meter.top, bottom: fields.meter.bottom };
	const notes = normalizeNotes(fields.notes.map((n) => ({ key: n.key, start: n.start, length: n.length, color: n.color })));
	return { title, tempo: fields.tempo, meter, notes };
}

/** Adds a song; returns the data and the new song's id */
export function addSong(data: ClavileData, fields: SongFields, now: UtcSeconds): { data: ClavileData; id: Id } {
	const id = newId(new Set(data.songs.map((s) => s.id)));
	const added: Song = { id, ...songFields(fields), created: now, edited: now };
	return { data: { ...data, songs: [...data.songs, added].sort(compareSongs) }, id };
}

/** Changes a song's title, tempo, time signature or notes */
export function updateSong(data: ClavileData, id: Id, changes: Partial<SongFields>, now: UtcSeconds): ClavileData {
	const index = data.songs.findIndex((s) => s.id === id);
	if (index === -1) throw new EditError('This song no longer exists.');
	const song = data.songs[index]!;
	const fields = songFields({ title: changes.title ?? song.title, tempo: changes.tempo ?? song.tempo, meter: changes.meter ?? song.meter, notes: changes.notes ?? song.notes });
	if (fields.title === song.title && fields.tempo === song.tempo && deepEqual(fields.meter, song.meter) && deepEqual(fields.notes, song.notes)) return data;
	const songs = data.songs.slice();
	songs[index] = { ...song, ...fields, edited: stamp(now, song.edited) };
	return { ...data, songs };
}

export function deleteSong(data: ClavileData, id: Id): ClavileData {
	const songs = data.songs.filter((s) => s.id !== id);
	return songs.length === data.songs.length ? data : { ...data, songs };
}
