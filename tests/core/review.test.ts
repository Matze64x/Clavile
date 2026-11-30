/** The review: the most due levels of what was learned, interleaved. */
import { describe, expect, it } from 'vitest';
import { addRound, completeLesson, dueCount, reviewDue, EMPTY_DATA, makeReview, parseClavile, reviewLevels, serializeClavile, updateRound, type ClavileData, type UtcSeconds } from '../../src/core';
import { topicInfo, type TopicKind } from '../../src/course/catalog';
import { parseQuestions } from '../../src/course/quiz';
import { Random } from '../../src/course/random';

const T = 1_800_000_000 as UtcSeconds;
const DAY = 86_400;

function learned(...lessons: [TopicKind, string][]): ClavileData {
	return lessons.reduce((d, [kind, lesson]) => completeLesson(d, kind, lesson, T), EMPTY_DATA);
}

/** A finished round at `level` with `progress`, at `time` */
function played(data: ClavileData, kind: TopicKind, level: number, progress: string, time: UtcSeconds): ClavileData {
	const { questions } = topicInfo(kind).generate(level, 5 + data.rounds.length);
	const added = addRound(data, { kind, level, questions, progress: '' }, time);
	return updateRound(added.data, added.id, { progress, finished: time }, time);
}

/** A review of `data` answered with `progress`, finished at `time` */
function reviewed(data: ClavileData, progress: string, time: UtcSeconds, seed = 1): ClavileData {
	const review = makeReview(data, time, new Random(seed))!;
	const added = addRound(data, { kind: 'review', level: review.level, questions: review.questions, progress: '' }, time);
	return updateRound(added.data, added.id, { progress, finished: time }, time);
}

const at = (days: number) => (T + days * DAY) as UtcSeconds;

describe('review', () => {
	it('needs a level passed: until then the course practices it', () => {
		const data = learned(['keyboard', 'white-names']);
		expect(makeReview(data, T, new Random(1))).toBeNull();
		expect(dueCount(data, at(5))).toBe(0);
		// a round that didn't pass isn't enough either
		expect(makeReview(played(data, 'keyboard', 1, '+++++-----', T), at(5), new Random(1))).toBeNull();
	});

	it('asks a passed level once it is due, with its source on each question', () => {
		const data = played(learned(['keyboard', 'white-names']), 'keyboard', 1, '+++++++++-', T);
		expect(dueCount(data, at(0.5))).toBe(0);
		expect(dueCount(data, at(2))).toBe(1);
		const review = makeReview(data, at(2), new Random(1))!;
		const questions = parseQuestions(review.questions)!;
		expect(questions).toHaveLength(10);
		expect(review.level).toBe(1);
		for (const q of questions) expect(q.source).toEqual({ kind: 'keyboard', level: 1 });
	});

	it('comes before the course when several levels are due, or one is long overdue', () => {
		const data = played(learned(['keyboard', 'white-names']), 'keyboard', 1, '++++++++++', T);
		expect(reviewDue(data, at(3))).toEqual({ count: 1, first: false });
		expect(reviewDue(data, at(4))).toEqual({ count: 1, first: true });
		let three = learned(['keyboard', 'white-names'], ['keyboard', 'steps'], ['reading', 'treble']);
		for (const [kind, level] of [['keyboard', 1], ['keyboard', 5], ['reading', 1]] as const) three = played(three, kind, level, '++++++++++', T);
		expect(reviewDue(three, at(2.5))).toEqual({ count: 3, first: true });
	});

	it('doubles the interval after a good day on time, not after practicing early', () => {
		const data = played(learned(['keyboard', 'white-names']), 'keyboard', 1, '++++++++++', T);
		expect(reviewLevels(data, T)[0]!.interval).toBe(2);
		// on time (day 2), all right: 4 days
		const onTime = reviewed(data, '++++++++++', at(2));
		expect(reviewLevels(onTime, at(2))[0]!.interval).toBe(4);
		// early (the next day), all right: still 2 days
		const early = reviewed(data, '++++++++++', at(1));
		expect(reviewLevels(early, at(1))[0]!.interval).toBe(2);
	});

	it('brings a forgotten level back soon, however often it was practiced', () => {
		let data = played(learned(['keyboard', 'white-names']), 'keyboard', 1, '++++++++++', T);
		for (const day of [2, 6, 14]) data = reviewed(data, '++++++++++', at(day));
		expect(reviewLevels(data, at(14))[0]!.interval).toBe(16);
		data = reviewed(data, '----------', at(30));
		expect(reviewLevels(data, at(30))[0]!.interval).toBe(0.5);
		expect(dueCount(data, at(30.5))).toBe(1);
		// half right: the interval halves
		data = reviewed(data, '+++++++---', at(31));
		expect(reviewLevels(data, at(31))[0]!.interval).toBe(0.5);
	});

	it('mixes the most due levels in turn, and its answers count for them', () => {
		let data = learned(['keyboard', 'white-names'], ['keyboard', 'octaves'], ['keyboard', 'steps'], ['keyboard', 'accidentals'], ['reading', 'treble'], ['reading', 'bass']);
		const levels: [TopicKind, number][] = [['keyboard', 1], ['keyboard', 2], ['keyboard', 3], ['keyboard', 4], ['keyboard', 5], ['reading', 1], ['reading', 2]];
		for (const [kind, level] of levels) data = played(data, kind, level, '++++++++++', T);
		const review = makeReview(data, at(3), new Random(3))!;
		const sources = parseQuestions(review.questions)!.map((q) => `${q.source!.kind}/${q.source!.level}`);
		expect(sources).toHaveLength(10);
		expect(new Set(sources).size).toBe(5);
		sources.forEach((s, i) => i > 0 && expect(s).not.toBe(sources[i - 1]));

		// answered all right: those levels aren't due any more, the other two still are
		const added = addRound(data, { kind: 'review', level: review.level, questions: review.questions, progress: '' }, at(3));
		const done = updateRound(added.data, added.id, { progress: '++++++++++', finished: at(3) }, at(3));
		const due = reviewLevels(done, at(3)).filter((l) => l.due >= 1).map((l) => `${l.kind}/${l.level}`);
		expect(due.some((d) => new Set(sources).has(d))).toBe(false);
		expect(due).toHaveLength(2);
	});

	it('is stored like any round, and read back the same', () => {
		const data = played(learned(['keyboard', 'white-names']), 'keyboard', 1, '++++++++++', T);
		const review = makeReview(data, at(3), new Random(2))!;
		const { data: withReview } = addRound(data, { kind: 'review', level: review.level, questions: review.questions, progress: '+-' }, at(3));
		const parsed = parseClavile(serializeClavile(withReview));
		expect(parsed.ok && parsed.data).toEqual(withReview);
	});
});
