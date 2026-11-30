/**
 * Statistics: points collected by practice rounds (each topic says how many a level is worth,
 * `TopicInfo.points`), per day, week and in total, and the streak of days with points. Days follow
 * the data's preferences (when a day starts, which day a week starts on).
 */
import { REVIEW, TOPICS, type TopicKind, type Level } from '../course/catalog';
import { addDays, daysBetween, dayOf, startOfWeek, type CivilDate } from './dates';
import type { ClavileData, Round } from './model';

/** The points a round brought: its level's points once solved, else none */
export function pointsOf(round: Round): number {
	return round.finished === null ? 0 : round.level;
}

export interface DayTotal {
	readonly day: CivilDate;
	readonly points: number;
	readonly rounds: number;
}

export interface LevelTotal {
	readonly kind: TopicKind;
	readonly level: Level;
	readonly rounds: number;
	readonly points: number;
}

export interface Statistics {
	readonly today: number;
	readonly week: number;
	readonly total: number;
	readonly rounds: number;
	/** Days in a row with points, up to today (today may still be without: then up to yesterday) */
	readonly streak: number;
	readonly bestStreak: number;
	/** The last `days` days, oldest first (days without points included) */
	readonly recent: readonly DayTotal[];
	/** Per topic and level, in the catalog's order; only those with rounds finished */
	readonly levels: readonly LevelTotal[];
}

/** Points and rounds per day, for the days that have any */
export function totalsByDay(data: ClavileData): Map<CivilDate, DayTotal> {
	const byDay = new Map<CivilDate, DayTotal>();
	for (const g of data.rounds) {
		if (g.finished === null) continue;
		const day = dayOf(g.finished, data.preferences.dayStart);
		const known = byDay.get(day) ?? { day, points: 0, rounds: 0 };
		byDay.set(day, { day, points: known.points + pointsOf(g), rounds: known.rounds + 1 });
	}
	return byDay;
}

export function statistics(data: ClavileData, today: CivilDate, days = 28): Statistics {
	const byDay = totalsByDay(data);
	const pointsOn = (d: CivilDate) => byDay.get(d)?.points ?? 0;
	const weekStart = startOfWeek(today, data.preferences.weekStart);
	let week = 0;
	for (let d = weekStart; d <= today; d = addDays(d, 1)) week += pointsOn(d);

	let streak = 0;
	for (let d = pointsOn(today) ? today : addDays(today, -1); pointsOn(d) > 0; d = addDays(d, -1)) streak++;
	let bestStreak = 0;
	let run = 0;
	let previous: CivilDate | null = null;
	for (const d of [...byDay.keys()].filter((k) => byDay.get(k)!.points > 0).sort()) {
		run = previous !== null && daysBetween(previous, d) === 1 ? run + 1 : 1;
		bestStreak = Math.max(bestStreak, run);
		previous = d;
	}

	const recent = Array.from({ length: days }, (_, i) => {
		const day = addDays(today, i - days + 1);
		return byDay.get(day) ?? { day, points: 0, rounds: 0 };
	});
	// (by the levels actually played: a stored round keeps its points when the table changes)
	const levels = [...TOPICS, REVIEW].flatMap((info) =>
		[...new Set(data.rounds.filter((g) => g.kind === info.kind && g.finished !== null).map((g) => g.level))].sort((a, b) => a - b).map((level) => {
			const solved = data.rounds.filter((g) => g.kind === info.kind && g.level === level && g.finished !== null);
			return { kind: info.kind, level, rounds: solved.length, points: solved.reduce((s, g) => s + pointsOf(g), 0) };
		}),
	).filter((l) => l.rounds > 0);
	const solved = data.rounds.filter((g) => g.finished !== null);
	return {
		today: pointsOn(today),
		week,
		total: solved.reduce((s, g) => s + pointsOf(g), 0),
		rounds: solved.length,
		streak,
		bestStreak,
		recent,
		levels,
	};
}
