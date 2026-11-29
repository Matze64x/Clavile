/**
 * The topics the app teaches, as "game kinds" (the name the data model shares with the sibling apps
 * Cogito and Discipline): each kind is a course topic with lessons and a practice drill. A `Game`
 * record is one practice round; its `puzzle` is the round's questions (`quiz.ts`, JSON text), its
 * `progress` one sign per answered question. Adding a topic: a file in `topics/`, an entry here,
 * and its lessons in the course stages (`course.ts`).
 */
import type { Level } from './levels';
import { isComplete, isValidProgress, parseRound, serializeRound, ROUND_LENGTH } from './quiz';
import { Random } from './random';
import type { SettingDef } from './settings';
import type { DrillLevel, KeyLabels, LessonDef, TopicDef } from './topic';
import { KEYBOARD } from './topics/keyboard';
import { READING } from './topics/reading';
import { RHYTHM } from './topics/rhythm';
import { SCALES_TOPIC } from './topics/scales';
import { KEYS } from './topics/keys';
import { INTERVALS } from './topics/intervals';
import { CHORDS_TOPIC } from './topics/chords';
import { HARMONY } from './topics/harmony';
import { MODES_TOPIC } from './topics/modes';
import { EAR } from './topics/ear';

export type GameKind = 'keyboard' | 'reading' | 'rhythm' | 'scales' | 'keys' | 'intervals' | 'chords' | 'harmony' | 'modes' | 'ear';

export interface GameInfo {
	readonly kind: GameKind;
	readonly name: string;
	/** One line for the menu */
	readonly tagline: string;
	/** The drill's levels, ascending: each is the points a round is worth (≈ its minutes); the n-th is rank n */
	readonly levels: readonly Level[];
	/** What each level asks, by rank */
	readonly levelTexts: readonly string[];
	/** What the player can set for this topic */
	readonly settings: readonly SettingDef[];
	/** The topic's lessons, in order (ids) */
	readonly lessons: readonly string[];
	/** The lessons themselves */
	readonly lessonDefs: readonly LessonDef[];
	isValidPuzzle(text: string): boolean;
	isValidProgress(text: string, puzzle: string): boolean;
	/** A new round (its text) and its starting progress */
	generate(level: Level, seed: number): { puzzle: string; progress: string };
	/** The starting progress of a (valid) round: to play it again */
	startProgress(puzzle: string): string;
	/** The round Play again gives (default: the same) */
	again?(puzzle: string, seed: number): string;
}

/** The key names shown on the piano (a setting of every topic) */
export const LABELS_SETTING = 'labels';

function labelsSetting(defaultValue: KeyLabels): SettingDef {
	return {
		key: LABELS_SETTING,
		label: 'Key names on the piano',
		default: defaultValue,
		options: [
			{ value: 'none', label: 'None', note: 'No names: find the keys from the black-key groups.' },
			{ value: 'c', label: 'C only', note: 'Each C shows its name and octave (C4 is middle C).' },
			{ value: 'all', label: 'All', note: 'Every white key shows its name.' },
		],
	};
}

/** What happens after a wrong answer (a setting of every topic) */
export const MISTAKES_SETTING = 'mistakes';

const MISTAKES: SettingDef = {
	key: MISTAKES_SETTING,
	label: 'After a wrong answer',
	default: 'retry',
	options: [
		{ value: 'retry', label: 'Try again', note: 'Keep trying until it\u2019s right; a hint shows the answer.' },
		{ value: 'show', label: 'Show the answer', note: 'The answer and why are shown at once; then go on.' },
	],
};

/** The difficulty rank (1, 2, …) of one of a game's levels */
export function rankOf(levels: readonly Level[], level: Level): number {
	const rank = levels.indexOf(level) + 1;
	if (!rank) throw new Error(`No such level: ${level}`);
	return rank;
}

function topic(kind: GameKind, def: TopicDef): GameInfo {
	const levels = def.levels.map((l: DrillLevel) => l.points);
	levels.forEach((p, i) => {
		if (i > 0 && p <= levels[i - 1]!) throw new Error(`${kind}: levels must rise`);
	});
	const valid = (text: string) => parseRound(text) !== null;
	return {
		kind,
		name: def.name,
		tagline: def.tagline,
		levels,
		levelTexts: def.levels.map((l) => l.text),
		settings: [labelsSetting(def.labels), MISTAKES],
		lessons: def.lessons.map((l) => l.id),
		lessonDefs: def.lessons,
		isValidPuzzle: valid,
		isValidProgress: (text, puzzle) => {
			const round = parseRound(puzzle);
			return round !== null && isValidProgress(text, round);
		},
		startProgress: () => '',
		generate: (level, seed) => {
			const questions = def.drill(rankOf(levels, level), new Random(seed));
			if (questions.length !== ROUND_LENGTH) throw new Error(`${kind}: a round of ${questions.length}`);
			return { puzzle: serializeRound({ questions }), progress: '' };
		},
	};
}

export const GAMES: readonly GameInfo[] = [
	topic('keyboard', KEYBOARD),
	topic('reading', READING),
	topic('rhythm', RHYTHM),
	topic('scales', SCALES_TOPIC),
	topic('keys', KEYS),
	topic('intervals', INTERVALS),
	topic('chords', CHORDS_TOPIC),
	topic('harmony', HARMONY),
	topic('modes', MODES_TOPIC),
	topic('ear', EAR),
];

export const GAME_KINDS: readonly GameKind[] = GAMES.map((g) => g.kind);

export function gameInfo(kind: GameKind): GameInfo {
	return GAMES.find((g) => g.kind === kind)!;
}

export function lessonDef(kind: GameKind, lesson: string): LessonDef | undefined {
	return gameInfo(kind).lessonDefs.find((l) => l.id === lesson);
}

export interface Choice {
	readonly kind: GameKind;
	readonly level: Level;
}

/** Every topic and level on offer */
export const CHOICES: readonly Choice[] = GAMES.flatMap((g) => g.levels.map((level) => ({ kind: g.kind, level })));

/** The levels some topic offers, ascending (what mixed practice can be asked to be worth) */
export const ALL_LEVELS: readonly Level[] = [...new Set(CHOICES.map((c) => c.level))].sort((a, b) => a - b);

/** A topic at exactly `level` points, picked at random (every topic offers 1–4) */
export function randomChoice(level: Level, random: () => number = Math.random): Choice | null {
	const fitting = CHOICES.filter((c) => c.level === level);
	return fitting.length ? fitting[Math.floor(random() * fitting.length)]! : null;
}

export function isGameKind(value: string): value is GameKind {
	return (GAME_KINDS as readonly string[]).includes(value);
}

/** Whether a round is finished (every question answered) */
export function isRoundComplete(puzzle: string, progress: string): boolean {
	const round = parseRound(puzzle);
	return round !== null && isComplete(progress, round);
}

export { type Level } from './levels';
