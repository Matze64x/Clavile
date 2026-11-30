/** Where the player is in the course: lessons completed, levels passed. */
import { describe, expect, it } from 'vitest';
import { addRound, completeLesson, EMPTY_DATA, hasPassed, isPassed, levelRecord, nextCourseStep, stepsDone, updateRound, type ClavileData, type UtcSeconds } from '../../src/core';
import { topicInfo } from '../../src/course/catalog';

const T = 1_800_000_000 as UtcSeconds;

/** The data with a finished keyboard round at 1 point, `progress` its answers */
function withRound(data: ClavileData, progress: string): ClavileData {
	const { questions } = topicInfo('keyboard').generate(1, 7 + data.rounds.length);
	// (each one finished a minute after the one before)
	const at = (T + 60 * data.rounds.length) as UtcSeconds;
	const added = addRound(data, { kind: 'keyboard', level: 1, questions, progress: '' }, at);
	return updateRound(added.data, added.id, { progress, finished: at }, at);
}

describe('course progress', () => {
	it('passes a level with 8 of 10 right at the first try, in a finished round', () => {
		expect(hasPassed(withRound(EMPTY_DATA, '+++++++---'), 'keyboard', 1)).toBe(false);
		const passed = withRound(EMPTY_DATA, '++++++++--');
		expect(isPassed(passed.rounds[0]!)).toBe(true);
		expect(hasPassed(passed, 'keyboard', 1)).toBe(true);
		expect(hasPassed(passed, 'keyboard', 2)).toBe(false);
	});

	it('leads from lessons to the practice of what they taught', () => {
		let data = EMPTY_DATA;
		expect(nextCourseStep(data)).toEqual({ type: 'lesson', kind: 'keyboard', lesson: 'black-groups' });
		data = completeLesson(completeLesson(data, 'keyboard', 'black-groups', T), 'keyboard', 'white-names', T);
		expect(nextCourseStep(data)).toEqual({ type: 'practice', kind: 'keyboard', level: 1 });
		expect(stepsDone(data)).toBe(2);
		// a round that didn't pass leaves the step open
		data = withRound(data, '+++++-----');
		expect(nextCourseStep(data)).toEqual({ type: 'practice', kind: 'keyboard', level: 1 });
		data = withRound(data, '+++++++++-');
		expect(nextCourseStep(data)).toEqual({ type: 'lesson', kind: 'keyboard', lesson: 'octaves' });
		expect(stepsDone(data)).toBe(3);
	});
});

describe('level record', () => {
	it('shows the last rounds, newest first, and is ready after two passed in a row', () => {
		let data = withRound(EMPTY_DATA, '+++++-----');
		expect(levelRecord(data, 'keyboard', 1)).toEqual({ recent: [5], passed: false, ready: false });
		data = withRound(data, '+++++++++-');
		expect(levelRecord(data, 'keyboard', 1)).toEqual({ recent: [9, 5], passed: true, ready: false });
		data = withRound(data, '++++++++--');
		data = withRound(data, '++++++++++');
		expect(levelRecord(data, 'keyboard', 1)).toEqual({ recent: [10, 8, 9], passed: true, ready: true });
		expect(levelRecord(data, 'keyboard', 2)).toEqual({ recent: [], passed: false, ready: false });
	});

	it('leaves replays (Play again: the same questions) out of passing and the record', () => {
		const first = withRound(EMPTY_DATA, '+++++-----');
		const { questions } = first.rounds[0]!;
		const added = addRound(first, { kind: 'keyboard', level: 1, questions, progress: '' }, (T + 120) as UtcSeconds);
		const replayed = updateRound(added.data, added.id, { progress: '++++++++++', finished: (T + 120) as UtcSeconds }, (T + 120) as UtcSeconds);
		expect(hasPassed(replayed, 'keyboard', 1)).toBe(false);
		expect(levelRecord(replayed, 'keyboard', 1).recent).toEqual([5]);
	});
});
