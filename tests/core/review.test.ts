/** The review: the most due levels of what was learned, interleaved. */
import { describe, expect, it } from 'vitest';
import { addRound, completeLesson, dueCount, EMPTY_DATA, makeReview, parseClavile, reviewLevels, serializeClavile, updateRound, type ClavileData, type UtcSeconds } from '../../src/core';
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
	const { questions } = topicInfo(kind).generate(level, 5);
	const added = addRound(data, { kind, level, questions, progress: '' }, time);
	return updateRound(added.data, added.id, { progress, finished: time }, time);
}

describe('review', () => {
	it('needs something learned', () => {
		expect(makeReview(EMPTY_DATA, T, new Random(1))).toBeNull();
		expect(dueCount(EMPTY_DATA, T)).toBe(0);
	});

	it('asks a level taught but never practiced, with its topic’s key labels', () => {
		const data = learned(['keyboard', 'white-names']);
		expect(dueCount(data, T)).toBe(1);
		const review = makeReview(data, T, new Random(1))!;
		const questions = parseQuestions(review.questions)!;
		expect(questions).toHaveLength(10);
		expect(review.level).toBe(1);
		for (const q of questions) {
			expect(q.source).toEqual({ kind: 'keyboard', level: 1 });
			expect(q.labels).toBe('none');
		}
	});

	it('spaces a level out: due again sooner after a weak round, later after a good one and more days', () => {
		const base = learned(['keyboard', 'white-names']);
		const good = played(base, 'keyboard', 1, '++++++++++', T);
		expect(reviewLevels(good, (T + DAY) as UtcSeconds)[0]!.due).toBeCloseTo(0.5);
		expect(reviewLevels(good, (T + 2 * DAY) as UtcSeconds)[0]!.due).toBeCloseTo(1);
		const weak = played(base, 'keyboard', 1, '+++++-----', T);
		expect(reviewLevels(weak, (T + DAY) as UtcSeconds)[0]!.due).toBeCloseTo(4);
		// practiced well on two days: twice the interval
		const twice = played(good, 'keyboard', 1, '++++++++++', (T + 2 * DAY) as UtcSeconds);
		expect(reviewLevels(twice, (T + 6 * DAY) as UtcSeconds)[0]!.due).toBeCloseTo(1);
	});

	it('mixes the most due levels in turn, and its answers count for them', () => {
		const data = learned(['keyboard', 'white-names'], ['keyboard', 'octaves'], ['keyboard', 'steps'], ['keyboard', 'accidentals'], ['reading', 'treble'], ['reading', 'bass']);
		const review = makeReview(data, T, new Random(3))!;
		const sources = parseQuestions(review.questions)!.map((q) => `${q.source!.kind}/${q.source!.level}`);
		expect(sources).toHaveLength(10);
		expect(new Set(sources).size).toBe(5);
		sources.forEach((s, i) => i > 0 && expect(s).not.toBe(sources[i - 1]));

		// answered all right: those levels aren't due any more, the others still are
		const added = addRound(data, { kind: 'review', level: review.level, questions: review.questions, progress: '' }, T);
		const done = updateRound(added.data, added.id, { progress: '++++++++++', finished: T }, T);
		const due = reviewLevels(done, T).filter((l) => l.due >= 1).map((l) => `${l.kind}/${l.level}`);
		expect(due.some((d) => new Set(sources).has(d))).toBe(false);
		expect(due.length).toBe(reviewLevels(data, T).length - 5);
	});

	it('is stored like any round, and read back the same', () => {
		const data = learned(['keyboard', 'white-names']);
		const review = makeReview(data, T, new Random(2))!;
		const { data: withReview } = addRound(data, { kind: 'review', level: review.level, questions: review.questions, progress: '+-' }, T);
		const parsed = parseClavile(serializeClavile(withReview));
		expect(parsed.ok && parsed.data).toEqual(withReview);
	});
});
