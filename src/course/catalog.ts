/**
 * The topics the app teaches (`TopicKind`: keyboard, reading, …), each with lessons and a practice
 * drill, as `TopicInfo`: what the data model and the screens need to know about a topic. A practice
 * round is stored as a `Round` (core/model.ts) whose `questions` are this catalog's text
 * (`quiz.ts`, JSON) and whose `progress` has one sign per answered question. Adding a topic: a file
 * in `topics/`, an entry here, and its lessons in the learning plan (`plan.ts`).
 */
import type { Level } from './levels';
import { isComplete, isValidProgress, parseQuestions, serializeQuestions, ROUND_LENGTH } from './quiz';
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

/** A topic, or 'review': rounds mixing what was learned in the others (`REVIEW`, `core/review.ts`) */
export type TopicKind = 'keyboard' | 'reading' | 'rhythm' | 'scales' | 'keys' | 'intervals' | 'chords' | 'harmony' | 'modes' | 'ear' | 'review';

export interface TopicInfo {
	readonly kind: TopicKind;
	readonly name: string;
	/** One line for the menu */
	readonly tagline: string;
	/** The drill's levels, ascending: each is the points a round is worth (≈ its minutes); the n-th is rank n */
	readonly levels: readonly Level[];
	/** What each level asks, by rank */
	readonly levelTexts: readonly string[];
	/** How each level's questions are answered, in full, by rank (`DrillLevel.how`; the review's are empty) */
	readonly levelHows: readonly string[];
	/** The lesson after which each level is practiced in the course, by rank (`DrillLevel.after`) */
	readonly levelAfter: readonly string[];
	/** What the player can set for this topic */
	readonly settings: readonly SettingDef[];
	/** The topic's lessons, in order (ids) */
	readonly lessons: readonly string[];
	/** The lessons themselves */
	readonly lessonDefs: readonly LessonDef[];
	isValidQuestions(text: string): boolean;
	isValidProgress(text: string, questions: string): boolean;
	/** A new round (its text) and its starting progress */
	generate(level: Level, seed: number): { questions: string; progress: string };
	/** The starting progress of a (valid) round: to play it again */
	startProgress(questions: string): string;
	/** The round Play again gives (default: the same) */
	again?(questions: string, seed: number): string;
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

/** The difficulty rank (1, 2, …) of one of a topic's levels */
export function rankOf(levels: readonly Level[], level: Level): number {
	const rank = levels.indexOf(level) + 1;
	if (!rank) throw new Error(`No such level: ${level}`);
	return rank;
}

function topic(kind: TopicKind, def: TopicDef): TopicInfo {
	const levels = def.levels.map((l: DrillLevel) => l.points);
	levels.forEach((p, i) => {
		if (i > 0 && p <= levels[i - 1]!) throw new Error(`${kind}: levels must rise`);
	});
	for (const l of def.levels) if (!def.lessons.some((x) => x.id === l.after)) throw new Error(`${kind}: level ${l.points} comes after no lesson "${l.after}"`);
	const valid = (text: string) => parseQuestions(text) !== null;
	return {
		kind,
		name: def.name,
		tagline: def.tagline,
		levels,
		levelTexts: def.levels.map((l) => l.text),
		levelHows: def.levels.map((l) => l.how),
		levelAfter: def.levels.map((l) => l.after),
		settings: [labelsSetting(def.labels), MISTAKES],
		lessons: def.lessons.map((l) => l.id),
		lessonDefs: def.lessons,
		isValidQuestions: valid,
		isValidProgress: (text, questions) => {
			const parsed = parseQuestions(questions);
			return parsed !== null && isValidProgress(text, parsed);
		},
		startProgress: () => '',
		generate: (level, seed) => {
			const questions = def.drill(rankOf(levels, level), new Random(seed));
			if (questions.length !== ROUND_LENGTH) throw new Error(`${kind}: a round of ${questions.length}`);
			return { questions: serializeQuestions(questions), progress: '' };
		},
	};
}

export const TOPICS: readonly TopicInfo[] = [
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

/** The topics with lessons and a drill (the menu's cards), not the review */
export const TOPIC_KINDS: readonly TopicKind[] = TOPICS.map((g) => g.kind);

/**
 * The review: not a topic of its own, but rounds of questions from the levels the player has
 * learned in the other topics, made from the data (`core/review.ts`), not by `generate`. Each
 * question names its `source` (topic and level) and carries its topic's key labels.
 */
export const REVIEW: TopicInfo = {
	kind: 'review',
	name: 'Review',
	tagline: 'What you have learned, mixed: the levels most due first.',
	levels: [1, 2, 3, 4, 5, 6],
	levelTexts: Array(6).fill('Mixed review'),
	levelHows: Array(6).fill(''),
	levelAfter: Array(6).fill(''),
	settings: [labelsSetting('none'), MISTAKES],
	lessons: [],
	lessonDefs: [],
	isValidQuestions: (text) => parseQuestions(text) !== null,
	isValidProgress: (text, questions) => {
		const parsed = parseQuestions(questions);
		return parsed !== null && isValidProgress(text, parsed);
	},
	startProgress: () => '',
	generate: () => {
		throw new Error('A review is made from the data (core/review.ts)');
	},
};

export function topicInfo(kind: TopicKind): TopicInfo {
	return kind === 'review' ? REVIEW : TOPICS.find((g) => g.kind === kind)!;
}

/** One of the topics with lessons (not the review) */
export function isTeachingTopic(value: string): value is TopicKind {
	return (TOPIC_KINDS as readonly string[]).includes(value);
}

export function lessonDef(kind: TopicKind, lesson: string): LessonDef | undefined {
	return topicInfo(kind).lessonDefs.find((l) => l.id === lesson);
}

export interface Choice {
	readonly kind: TopicKind;
	readonly level: Level;
}

/** Every topic and level on offer */
export const CHOICES: readonly Choice[] = TOPICS.flatMap((g) => g.levels.map((level) => ({ kind: g.kind, level })));

/** The levels some topic offers, ascending (what mixed practice can be asked to be worth) */
export const ALL_LEVELS: readonly Level[] = [...new Set(CHOICES.map((c) => c.level))].sort((a, b) => a - b);

/** The lesson that teaches what a level asks (`DrillLevel.after`) */
export function lessonForLevel(kind: TopicKind, level: Level): string {
	const info = topicInfo(kind);
	return info.levelAfter[info.levels.indexOf(level)]!;
}

/**
 * A topic at exactly `level` points, picked at random (every topic offers 1–4); among the ones
 * `taught` if there are any (what the player has learned), else among all.
 */
export function randomChoice(level: Level, random: () => number = Math.random, taught: (c: Choice) => boolean = () => true): Choice | null {
	const fitting = CHOICES.filter((c) => c.level === level);
	const learned = fitting.filter(taught);
	const from = learned.length ? learned : fitting;
	return from.length ? from[Math.floor(random() * from.length)]! : null;
}

export function isTopicKind(value: string): value is TopicKind {
	return value === 'review' || isTeachingTopic(value);
}

/** Whether a round is finished (every question answered) */
export function isRoundComplete(questions: string, progress: string): boolean {
	const parsed = parseQuestions(questions);
	return parsed !== null && isComplete(progress, parsed);
}

export { type Level } from './levels';
