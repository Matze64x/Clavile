/**
 * The data: the app's preferences, each topic's settings, the practice rounds (in progress and
 * finished), the lessons completed and the user's songs. Plain immutable objects; changes go through `edit.ts`, which
 * keeps the invariants.
 */
import { topicInfo, type TopicKind, type Level } from '../course/catalog';
import { defaultValues, type SettingValues } from '../course/settings';
import type { UtcSeconds, Weekday } from './dates';
import { compareIds, type Id } from './ids';
import type { SongNote } from '../songs/song';
import type { TimeSignature } from '../music/rhythm';

export interface Round {
	readonly id: Id;
	readonly kind: TopicKind;
	readonly level: Level;
	/** The round's questions (`rounds/quiz.ts`, JSON text); never changes */
	readonly questions: string;
	/** The player's progress in its round's text form */
	readonly progress: string;
	/** Hints asked for */
	readonly hints: number;
	readonly started: UtcSeconds;
	/** When it was solved; null while in progress */
	readonly finished: UtcSeconds | null;
	readonly edited: UtcSeconds;
}

/** A topic's settings, once changed from the defaults (the same on every synced device) */
export interface TopicSettings {
	readonly kind: TopicKind;
	/** Every setting the round declares (`TopicInfo.settings`), each an allowed option */
	readonly values: SettingValues;
	readonly edited: UtcSeconds;
}

/** A tutorial lesson the player completed */
export interface CompletedLesson {
	readonly kind: TopicKind;
	/** One of the round's `TopicInfo.lessons` */
	readonly lesson: string;
	readonly completed: UtcSeconds;
}

/** A song the user wrote down (`songs/song.ts`), to play along with */
export interface Song {
	readonly id: Id;
	/** Trimmed, at most `MAX_TITLE` characters; may be empty ("Untitled") */
	readonly title: string;
	/** Quarter notes per minute */
	readonly tempo: number;
	readonly meter: TimeSignature;
	/** Sorted by `compareNotes`, no exact duplicates */
	readonly notes: readonly SongNote[];
	readonly created: UtcSeconds;
	readonly edited: UtcSeconds;
}

/** The days a week can start on: Monday or Sunday */
export type WeekStart = Extract<Weekday, 1 | 7>;

/** Day starts that can be chosen: midnight to 06:00, in half hours (minutes after midnight) */
export const DAY_STARTS: readonly number[] = Object.freeze(Array.from({ length: 13 }, (_, i) => i * 30));

/** How days and weeks are counted (for the statistics); the same on every synced device */
export interface Preferences {
	/** When a new day starts, in minutes after midnight (one of `DAY_STARTS`; 240: until 04:00 it's still yesterday) */
	readonly dayStart: number;
	readonly weekStart: WeekStart;
	/** The last change; null while never changed (the defaults) */
	readonly edited: UtcSeconds | null;
}

export const DEFAULT_PREFERENCES: Preferences = Object.freeze({ dayStart: 0, weekStart: 1, edited: null });

export function isDayStart(value: unknown): value is number {
	return typeof value === 'number' && DAY_STARTS.includes(value) && !Object.is(value, -0);
}

export function isWeekStart(value: unknown): value is WeekStart {
	return value === 1 || value === 7;
}

export interface ClavileData {
	readonly preferences: Preferences;
	/** At most one per kind, sorted by kind; a kind without one has the defaults */
	readonly settings: readonly TopicSettings[];
	/** Sorted by `compareRounds` */
	readonly rounds: readonly Round[];
	/** At most one per kind and lesson, sorted by `compareLessons` */
	readonly lessons: readonly CompletedLesson[];
	/** Sorted by `compareSongs` */
	readonly songs: readonly Song[];
}

export const EMPTY_DATA: ClavileData = Object.freeze({ preferences: DEFAULT_PREFERENCES, settings: Object.freeze([]), rounds: Object.freeze([]), lessons: Object.freeze([]), songs: Object.freeze([]) });

/** Hints are counted up to this */
export const MAX_COUNT = 1_000_000_000;

export function isCount(value: number): boolean {
	return Number.isInteger(value) && value >= 0 && value <= MAX_COUNT;
}

/** Oldest first, then by id */
export function compareRounds(a: Round, b: Round): number {
	return a.started !== b.started ? a.started - b.started : compareIds(a.id, b.id);
}

/** Oldest first, then by id */
export function compareSongs(a: Song, b: Song): number {
	return a.created !== b.created ? a.created - b.created : compareIds(a.id, b.id);
}

export function compareSettings(a: TopicSettings, b: TopicSettings): number {
	return a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0;
}

export function lessonKey(l: Pick<CompletedLesson, 'kind' | 'lesson'>): string {
	return `${l.kind}/${l.lesson}`;
}

export function compareLessons(a: CompletedLesson, b: CompletedLesson): number {
	const [x, y] = [lessonKey(a), lessonKey(b)];
	return x < y ? -1 : x > y ? 1 : 0;
}

/** The round being played of a kind (the latest unfinished one), if any */
export function currentRound(data: ClavileData, kind: TopicKind): Round | undefined {
	return data.rounds.findLast((g) => g.kind === kind && g.finished === null);
}

/** A topic's settings: the stored ones, else the defaults */
export function settingsOf(data: ClavileData, kind: TopicKind): SettingValues {
	return data.settings.find((s) => s.kind === kind)?.values ?? defaultValues(topicInfo(kind).settings);
}

export function isLessonDone(data: ClavileData, kind: TopicKind, lesson: string): boolean {
	return data.lessons.some((l) => l.kind === kind && l.lesson === lesson);
}
