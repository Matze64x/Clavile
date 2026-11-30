/**
 * Where the player is in the course (`course/plan.ts`): which steps are done. A lesson is done once
 * completed; a practice step once a round at its level had `PASS_MARK` answers right at the first
 * try (hints and mistakes don't count as first tries).
 */
import { lessonForLevel, type Level, type TopicKind } from '../course/catalog';
import { nextStep, nextStepAfter, PASS_MARK, STEPS, type CourseStep } from '../course/plan';
import { rightFirstTime } from '../course/quiz';
import { isLessonDone, type ClavileData, type Round } from './model';

/** The lesson that teaches what the level asks is done (any level can be practiced anyway) */
export function isLevelTaught(data: ClavileData, kind: TopicKind, level: Level): boolean {
	return isLessonDone(data, kind, lessonForLevel(kind, level));
}

/** A finished round with enough right at the first try */
export function isPassed(round: Round): boolean {
	return round.finished !== null && rightFirstTime(round.progress) >= PASS_MARK;
}

/** Whether a round at this level was passed */
export function hasPassed(data: ClavileData, kind: TopicKind, level: Level): boolean {
	return data.rounds.some((r) => r.kind === kind && r.level === level && isPassed(r));
}

export function isStepDone(data: ClavileData, step: CourseStep): boolean {
	return step.type === 'lesson' ? isLessonDone(data, step.kind, step.lesson) : hasPassed(data, step.kind, step.level);
}

/** How many of the course's steps are done */
export function stepsDone(data: ClavileData): number {
	return STEPS.filter((s) => isStepDone(data, s)).length;
}

/** The course's first step not done yet (null: all done) */
export function nextCourseStep(data: ClavileData): CourseStep | null {
	return nextStep((s) => isStepDone(data, s));
}

/** The first step after `step` not done yet: where its "next" leads */
export function courseStepAfter(data: ClavileData, step: CourseStep): CourseStep | null {
	return nextStepAfter(step, (s) => isStepDone(data, s));
}

/** How a level has gone: what the player has shown they master */
export interface LevelRecord {
	/** Right at the first try in the last finished rounds at this level, newest first (up to 3) */
	readonly recent: readonly number[];
	/** A round at this level was passed (the course's practice step is done) */
	readonly passed: boolean;
	/** The last two rounds both passed: time for the next level */
	readonly ready: boolean;
}

export function levelRecord(data: ClavileData, kind: TopicKind, level: Level): LevelRecord {
	const finished = data.rounds.filter((r) => r.kind === kind && r.level === level && r.finished !== null).sort((a, b) => b.finished! - a.finished! || (a.id < b.id ? 1 : -1));
	const recent = finished.slice(0, 3).map((r) => rightFirstTime(r.progress));
	return { recent, passed: finished.some(isPassed), ready: recent.length >= 2 && recent[0]! >= PASS_MARK && recent[1]! >= PASS_MARK };
}
