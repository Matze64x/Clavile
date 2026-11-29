/** Points and statistics: per day (following the day start), week, total and streaks. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addDays, addRound, civilDate, dayOf, EMPTY_DATA, setPreferences, startOfWeek, statistics, today, updateRound, weekday, type CivilDate, type ClavileData, type UtcSeconds } from '../../src/core';
import type { Level } from '../../src/course/catalog';
import { ROUND_B, START, ROUND_A } from './random-data';

/** Local time as UTC seconds */
const local = (y: number, m: number, d: number, h = 12, min = 0) => (new Date(y, m - 1, d, h, min).getTime() / 1000) as UtcSeconds;

function solved(data: ClavileData, level: Level, at: UtcSeconds): ClavileData {
	const added = addRound(data, { kind: 'keyboard', level, questions: ROUND_A, progress: START }, at);
	return updateRound(added.data, added.id, { finished: at }, at);
}

describe('days', () => {
	afterEach(() => vi.useRealTimers());

	it('count a time before the day start for the day before', () => {
		expect(dayOf(local(2026, 11, 28, 1, 30))).toBe('2026-11-28');
		expect(dayOf(local(2026, 11, 28, 1, 30), 240)).toBe('2026-11-27');
		expect(dayOf(local(2026, 11, 28, 4, 0), 240)).toBe('2026-11-28');
		vi.useFakeTimers();
		vi.setSystemTime(new Date(2026, 0, 1, 2, 0));
		expect(today(180)).toBe('2025-12-31');
	});

	it('do calendar arithmetic', () => {
		const d = (t: string) => t as CivilDate;
		expect(addDays(d('2026-12-31'), 1)).toBe('2027-01-01');
		expect(addDays(d('2024-03-01'), -1)).toBe('2024-02-29');
		expect(weekday(civilDate(2026, 11, 29))).toBe(7);
		expect(startOfWeek(d('2026-11-29'), 1)).toBe('2026-11-23');
		expect(startOfWeek(d('2026-11-29'), 7)).toBe('2026-11-29');
	});
});

describe('statistics', () => {
	it('adds up points by level, per day, week and in total, and counts streaks', () => {
		let data = EMPTY_DATA;
		data = solved(data, 4, local(2026, 11, 20)); // Fri, before a gap
		data = solved(data, 10, local(2026, 11, 24)); // Tue
		data = solved(data, 20, local(2026, 11, 25)); // Wed
		data = solved(data, 6, local(2026, 11, 26)); // Thu
		data = solved(data, 6, local(2026, 11, 26, 18));
		// unfinished rounds bring nothing
		data = addRound(data, { kind: 'scales', level: 50, questions: ROUND_B, progress: START }, local(2026, 11, 26)).data;
		const s = statistics(data, '2026-11-27' as CivilDate);
		expect(s.today).toBe(0);
		expect(s.week).toBe(10 + 20 + 12); // the week starts on Monday the 23rd
		expect(s.total).toBe(4 + 10 + 20 + 12);
		expect(s.rounds).toBe(5);
		// nothing yet today: the streak still counts up to yesterday
		expect(s.streak).toBe(3);
		expect(s.bestStreak).toBe(3);
		expect(s.recent).toHaveLength(28);
		expect(s.recent.at(-1)).toEqual({ day: '2026-11-27', points: 0, rounds: 0 });
		expect(s.recent.at(-2)).toEqual({ day: '2026-11-26', points: 12, rounds: 2 });
		expect(s.levels.map((l) => [l.level, l.rounds, l.points])).toEqual([
			[4, 1, 4],
			[6, 2, 12],
			[10, 1, 10],
			[20, 1, 20],
		]);
		// a week starting on Sunday the 22nd counts the same days here; the streak breaks after a day without
		expect(statistics(setPreferences(data, { weekStart: 7 }, local(2026, 11, 27)), '2026-11-27' as CivilDate).week).toBe(42);
		expect(statistics(data, '2026-11-29' as CivilDate).streak).toBe(0);
	});

	it('moves a late-night questions to the day before when the day starts later', () => {
		const data = solved(EMPTY_DATA, 4, local(2026, 11, 27, 2, 0));
		expect(statistics(data, '2026-11-27' as CivilDate).today).toBe(4);
		const late = setPreferences(data, { dayStart: 240 }, local(2026, 11, 27));
		expect(statistics(late, '2026-11-27' as CivilDate).today).toBe(0);
		expect(statistics(late, '2026-11-27' as CivilDate).recent.at(-2)!.points).toBe(4);
	});
});

describe('statistics with a clock running ahead', () => {
	it('counts a questions finished "tomorrow" (another device’s clock) in the total only', () => {
		const data = solved(EMPTY_DATA, 20, local(2026, 11, 28));
		const s = statistics(data, '2026-11-27' as CivilDate);
		expect([s.today, s.week, s.streak, s.total]).toEqual([0, 0, 0, 20]);
	});
});
