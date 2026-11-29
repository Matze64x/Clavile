/**
 * The data: the app's preferences, each topic's settings, the practice rounds played (in progress
 * and finished) and the lessons completed. Plain immutable objects; changes go through `edit.ts`,
 * which keeps the invariants.
 *
 * (Names are shared with the sibling apps Cogito and Discipline, so fixes port between them: a
 * "game kind" is a topic, a `Game` is one practice round, its `puzzle` the round's questions.)
 */
import { gameInfo, type GameKind, type Level } from '../games/catalog';
import { defaultValues, type SettingValues } from '../games/settings';
import type { UtcSeconds, Weekday } from './dates';
import { compareIds, type Id } from './ids';

export interface Game {
	readonly id: Id;
	readonly kind: GameKind;
	readonly level: Level;
	/** The round's questions (`games/quiz.ts`, JSON text); never changes */
	readonly puzzle: string;
	/** The player's progress in its game's text form */
	readonly progress: string;
	/** Hints asked for */
	readonly hints: number;
	readonly started: UtcSeconds;
	/** When it was solved; null while in progress */
	readonly finished: UtcSeconds | null;
	readonly edited: UtcSeconds;
}

/** A game kind's settings, once changed from the defaults (the same on every synced device) */
export interface GameSettings {
	readonly kind: GameKind;
	/** Every setting the game declares (`GameInfo.settings`), each an allowed option */
	readonly values: SettingValues;
	readonly edited: UtcSeconds;
}

/** A tutorial lesson the player completed */
export interface Lesson {
	readonly kind: GameKind;
	/** One of the game's `GameInfo.lessons` */
	readonly lesson: string;
	readonly completed: UtcSeconds;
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
	readonly settings: readonly GameSettings[];
	/** Sorted by `compareGames` */
	readonly games: readonly Game[];
	/** At most one per kind and lesson, sorted by `compareLessons` */
	readonly lessons: readonly Lesson[];
}

export const EMPTY_DATA: ClavileData = Object.freeze({ preferences: DEFAULT_PREFERENCES, settings: Object.freeze([]), games: Object.freeze([]), lessons: Object.freeze([]) });

/** Hints are counted up to this */
export const MAX_COUNT = 1_000_000_000;

export function isCount(value: number): boolean {
	return Number.isInteger(value) && value >= 0 && value <= MAX_COUNT;
}

/** Oldest first, then by id */
export function compareGames(a: Game, b: Game): number {
	return a.started !== b.started ? a.started - b.started : compareIds(a.id, b.id);
}

export function compareSettings(a: GameSettings, b: GameSettings): number {
	return a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0;
}

export function lessonKey(l: Pick<Lesson, 'kind' | 'lesson'>): string {
	return `${l.kind}/${l.lesson}`;
}

export function compareLessons(a: Lesson, b: Lesson): number {
	const [x, y] = [lessonKey(a), lessonKey(b)];
	return x < y ? -1 : x > y ? 1 : 0;
}

/** The game being played of a kind (the latest unfinished one), if any */
export function currentGame(data: ClavileData, kind: GameKind): Game | undefined {
	return data.games.findLast((g) => g.kind === kind && g.finished === null);
}

/** A game kind's settings: the stored ones, else the defaults */
export function settingsOf(data: ClavileData, kind: GameKind): SettingValues {
	return data.settings.find((s) => s.kind === kind)?.values ?? defaultValues(gameInfo(kind).settings);
}

export function isLessonDone(data: ClavileData, kind: GameKind, lesson: string): boolean {
	return data.lessons.some((l) => l.kind === kind && l.lesson === lesson);
}
