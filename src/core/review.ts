/**
 * The review: rounds mixing questions from the levels the player has learned, the most due first
 * (spaced and interleaved practice: what's about to be forgotten comes back, and similar things
 * come in turn, so they must be told apart).
 *
 * Each level taught (its lesson done) has a history: every answer given at it, in its own rounds
 * and in reviews (a review question names its `source`). A level is due once the time since it was
 * last practiced reaches its interval, which grows with how well it went lately and with the number
 * of days it was practiced on (each day of practice spaces the next one further out).
 */
import { isTeachingTopic, LABELS_SETTING, TOPICS, topicInfo, type Level, type TopicKind } from '../course/catalog';
import { parseQuestions, ROUND_LENGTH, serializeQuestions, type Question } from '../course/quiz';
import type { KeyLabels } from '../course/topic';
import { Random } from '../course/random';
import type { UtcSeconds } from './dates';
import { settingsOf, type ClavileData } from './model';
import { isLevelTaught } from './progress';

const DAY = 86_400;
/** At most this many levels in one review (two questions each) */
const LEVELS_PER_REVIEW = 5;

export interface ReviewLevel {
	readonly kind: TopicKind;
	readonly level: Level;
	/** When it was last practiced (null: never) */
	readonly last: UtcSeconds | null;
	/** Right at the first try among its last 10 answers (null: none yet) */
	readonly accuracy: number | null;
	/** The days it was practiced on */
	readonly days: number;
	/** The time since it was last practiced, in intervals: due at 1 (never practiced: 1) */
	readonly due: number;
}

interface Answer {
	readonly time: UtcSeconds;
	readonly right: boolean;
}

/** Every answer given, by level ("kind/level"), oldest first */
function answersByLevel(data: ClavileData): Map<string, Answer[]> {
	const byLevel = new Map<string, Answer[]>();
	const add = (kind: string, level: number, answer: Answer) => {
		const key = `${kind}/${level}`;
		byLevel.set(key, [...(byLevel.get(key) ?? []), answer]);
	};
	for (const round of data.rounds) {
		const time = round.finished ?? round.edited;
		const sources = round.kind === 'review' ? (parseQuestions(round.questions) ?? []).map((q) => q.source) : null;
		[...round.progress].forEach((sign, i) => {
			const source = sources ? sources[i] : { kind: round.kind, level: round.level };
			if (source && isTeachingTopic(source.kind)) add(source.kind, source.level, { time, right: sign === '+' });
		});
	}
	for (const answers of byLevel.values()) answers.sort((a, b) => a.time - b.time);
	return byLevel;
}

/** Days until a level is due again: longer the better it went, and doubling with each day practiced (up to 8 times) */
function intervalDays(accuracy: number, days: number): number {
	const base = accuracy >= 0.9 ? 2 : accuracy >= 0.8 ? 1 : accuracy >= 0.6 ? 0.5 : 0.25;
	return base * Math.min(8, 2 ** Math.max(0, days - 1));
}

/** The levels taught so far, with how due each is, the most due first */
export function reviewLevels(data: ClavileData, now: UtcSeconds): ReviewLevel[] {
	const answers = answersByLevel(data);
	const levels: ReviewLevel[] = [];
	for (const info of TOPICS) {
		for (const level of info.levels) {
			if (!isLevelTaught(data, info.kind, level)) continue;
			const given = answers.get(`${info.kind}/${level}`) ?? [];
			if (!given.length) {
				levels.push({ kind: info.kind, level, last: null, accuracy: null, days: 0, due: 1 });
				continue;
			}
			const recent = given.slice(-10);
			const accuracy = recent.filter((a) => a.right).length / recent.length;
			const days = new Set(given.map((a) => Math.floor(a.time / DAY))).size;
			const last = given.at(-1)!.time;
			levels.push({ kind: info.kind, level, last, accuracy, days, due: Math.max(0, now - last) / (intervalDays(accuracy, days) * DAY) });
		}
	}
	return levels.sort((a, b) => b.due - a.due);
}

/** How many levels are due for review now */
export function dueCount(data: ClavileData, now: UtcSeconds): number {
	return reviewLevels(data, now).filter((l) => l.due >= 1).length;
}

/**
 * A review round: questions from the most due levels (up to 5, two each), taken in turn, so no two
 * in a row come from the same level. Its points are the levels' average. Null if nothing is taught.
 */
export function makeReview(data: ClavileData, now: UtcSeconds, random: Random): { questions: string; level: Level } | null {
	const levels = reviewLevels(data, now);
	if (!levels.length) return null;
	// the most due; among equally due ones (e.g. never practiced) a random few (sorting keeps the shuffled order of ties)
	const chosen = random.shuffle(levels).sort((a, b) => b.due - a.due).slice(0, LEVELS_PER_REVIEW);
	const perLevel = Math.ceil(ROUND_LENGTH / chosen.length);
	const pools = chosen.map((l) => {
		const labels = settingsOf(data, l.kind)[LABELS_SETTING] as KeyLabels;
		const drill = parseQuestions(topicInfo(l.kind).generate(l.level, random.int(2 ** 32)).questions)!;
		return drill.slice(0, perLevel).map((q): Question => ({ ...q, labels: q.labels ?? labels, source: { kind: l.kind, level: l.level } }));
	});
	// in turn: one from each level, then the second of each, …
	const questions = Array.from({ length: perLevel }, (_, i) => pools.map((pool) => pool[i]).filter((q) => q !== undefined)).flat().slice(0, ROUND_LENGTH);
	const level = Math.max(1, Math.round(questions.reduce((sum, q) => sum + q.source!.level, 0) / questions.length));
	return { questions: serializeQuestions(questions), level };
}
