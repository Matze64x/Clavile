/**
 * The review: rounds mixing questions from the levels the player has passed, the most due first
 * (spaced and interleaved practice: what's about to be forgotten comes back, and similar things
 * come in turn, so they must be told apart). Levels not passed yet are the course's practice steps.
 *
 * Each level has a history: every answer given at it, in its own rounds and in reviews (a review
 * question names its `source`), taken day by day (the data's day start). The first day sets its
 * interval by how it went; each later day that came when the level was due and went well doubles
 * it (up to two months); a day that went badly shrinks it, down to half a day. Practicing a level
 * early, before it's due, doesn't stretch its interval. A level is due when the time since it was
 * last practiced reaches its interval.
 */
import { isTeachingTopic, TOPICS, topicInfo, type Level, type TopicKind } from '../course/catalog';
import { parseQuestions, ROUND_LENGTH, serializeQuestions, type Question } from '../course/quiz';
import { Random } from '../course/random';
import { dayOf, type UtcSeconds } from './dates';
import type { ClavileData } from './model';
import { hasPassed } from './progress';

const DAY = 86_400;
/** At most this many levels in one review (two questions each) */
const LEVELS_PER_REVIEW = 5;
/** Intervals, in days */
const SHORTEST = 0.5;
const LONGEST = 60;
/** A day of practice this far into the interval counts as on time (earlier: it doesn't stretch it) */
const ON_TIME = 0.8;

export interface ReviewLevel {
	readonly kind: TopicKind;
	readonly level: Level;
	/** When it was last practiced */
	readonly last: UtcSeconds;
	/** Days until it's due again after `last` */
	readonly interval: number;
	/** The time since it was last practiced, in intervals: due at 1 */
	readonly due: number;
}

interface Answer {
	readonly time: UtcSeconds;
	readonly right: boolean;
}

/** Every answer given, by level ("kind/level"), oldest first */
function answersByLevel(data: ClavileData): Map<string, Answer[]> {
	const byLevel = new Map<string, Answer[]>();
	for (const round of data.rounds) {
		const time = round.finished ?? round.edited;
		const sources = round.kind === 'review' ? (parseQuestions(round.questions) ?? []).map((q) => q.source) : null;
		[...round.progress].forEach((sign, i) => {
			const source = sources ? sources[i] : { kind: round.kind, level: round.level };
			if (!source || !isTeachingTopic(source.kind)) return;
			const key = `${source.kind}/${source.level}`;
			const answers = byLevel.get(key) ?? [];
			if (!answers.length) byLevel.set(key, answers);
			answers.push({ time, right: sign === '+' });
		});
	}
	for (const answers of byLevel.values()) answers.sort((a, b) => a.time - b.time);
	return byLevel;
}

/** A level's interval and last practice, from its answers day by day (null: none) */
function schedule(answers: readonly Answer[], dayStart: number): { interval: number; last: UtcSeconds } | null {
	const days = new Map<string, Answer[]>();
	for (const a of answers) {
		const day = dayOf(a.time, dayStart);
		const list = days.get(day) ?? [];
		if (!list.length) days.set(day, list);
		list.push(a);
	}
	let interval = 0;
	let last: UtcSeconds | null = null;
	for (const day of days.values()) {
		const accuracy = day.filter((a) => a.right).length / day.length;
		if (last === null) interval = accuracy >= 0.9 ? 2 : accuracy >= 0.8 ? 1 : SHORTEST;
		else if (accuracy < 0.6) interval = SHORTEST;
		else if (accuracy < 0.8) interval = Math.max(SHORTEST, interval / 2);
		else if (day[0]!.time - last >= ON_TIME * interval * DAY) interval = Math.min(LONGEST, interval * 2);
		last = day.at(-1)!.time;
	}
	return last === null ? null : { interval, last };
}

/** The levels passed so far, with how due each is, the most due first */
export function reviewLevels(data: ClavileData, now: UtcSeconds): ReviewLevel[] {
	const answers = answersByLevel(data);
	const levels: ReviewLevel[] = [];
	for (const info of TOPICS) {
		for (const level of info.levels) {
			if (!hasPassed(data, info.kind, level)) continue;
			const planned = schedule(answers.get(`${info.kind}/${level}`) ?? [], data.preferences.dayStart);
			if (!planned) continue;
			levels.push({ kind: info.kind, level, ...planned, due: Math.max(0, now - planned.last) / (planned.interval * DAY) });
		}
	}
	return levels.sort((a, b) => b.due - a.due);
}

/** How many levels are due for review now, and whether to review before going on with the course */
export function reviewDue(data: ClavileData, now: UtcSeconds): { count: number; first: boolean } {
	const due = reviewLevels(data, now).filter((l) => l.due >= 1);
	// (several due, or one left for twice its interval: what's learned comes before what's new)
	return { count: due.length, first: due.length >= 3 || due.some((l) => l.due >= 2) };
}

/** How many levels are due for review now */
export function dueCount(data: ClavileData, now: UtcSeconds): number {
	return reviewDue(data, now).count;
}

/**
 * A review round: questions from the most due levels (up to 5, two each), taken in turn, so no two
 * in a row come from the same level. Its points are the levels' average. Null if no level was passed yet.
 */
export function makeReview(data: ClavileData, now: UtcSeconds, random: Random): { questions: string; level: Level } | null {
	const levels = reviewLevels(data, now);
	if (!levels.length) return null;
	// the most due (ties in random order: sorting keeps the shuffled order of equals)
	const chosen = random.shuffle(levels).sort((a, b) => b.due - a.due).slice(0, LEVELS_PER_REVIEW);
	const perLevel = Math.ceil(ROUND_LENGTH / chosen.length);
	const pools = chosen.map((l) => {
		const drill = parseQuestions(topicInfo(l.kind).generate(l.level, random.int(2 ** 32)).questions)!;
		return drill.slice(0, perLevel).map((q): Question => ({ ...q, source: { kind: l.kind, level: l.level } }));
	});
	// in turn: one from each level, then the second of each, …
	const questions = Array.from({ length: perLevel }, (_, i) => pools.map((pool) => pool[i]).filter((q) => q !== undefined)).flat().slice(0, ROUND_LENGTH);
	const level = Math.max(1, Math.round(questions.reduce((sum, q) => sum + q.source!.level, 0) / questions.length));
	return { questions: serializeQuestions(questions), level };
}
