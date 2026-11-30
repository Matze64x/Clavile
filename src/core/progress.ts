/**
 * Where the player is in the course (`course/plan.ts`): which steps are done. A lesson is done once
 * completed; a practice step once a round at its level had `PASS_MARK` answers right at the first
 * try (hints and mistakes don't count as first tries).
 */
import type { Level, TopicKind } from '../course/catalog';
import { nextStep, nextStepAfter, PASS_MARK, STEPS, type CourseStep } from '../course/plan';
import { rightFirstTime } from '../course/quiz';
import { isLessonDone, type ClavileData, type Round } from './model';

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
