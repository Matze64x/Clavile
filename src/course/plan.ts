/**
 * The learning plan (LEARNING-PLAN.md) as the app follows it: four stages, each a list of lessons
 * from several topics in the order they're taught. Ear training runs alongside from stage 2.
 * After a lesson come the practice levels it completes (`DrillLevel.after`): the course is a
 * sequence of steps, lessons and practice, so what was just learned is practiced right away.
 * `tests/course/topics.test.ts` checks that every lesson and every level appears exactly once.
 */
import { topicInfo, lessonDef, type Level, type TopicKind } from './catalog';
import type { LessonDef } from './topic';

export interface CourseLesson {
	readonly kind: TopicKind;
	readonly lesson: string;
}

/** A step of the course: a lesson, or a practice round at one of a topic's levels */
export type CourseStep = ({ readonly type: 'lesson' } & CourseLesson) | { readonly type: 'practice'; readonly kind: TopicKind; readonly level: Level };

export interface Stage {
	readonly name: string;
	readonly goal: string;
	readonly lessons: readonly CourseLesson[];
	/** Its lessons, each followed by the practice levels it completes */
	readonly steps: readonly CourseStep[];
}

/** A practice step is done when a round at its level had at least this many right at the first try (of 10) */
export const PASS_MARK = 8;

/** All lessons of a topic, or some by id */
const of = (kind: TopicKind, ids?: readonly string[]): CourseLesson[] => (ids ?? topicInfo(kind).lessons).map((lesson) => ({ kind, lesson }));

/** A lesson and the practice levels that come after it (easiest first) */
function stepsAfter(l: CourseLesson): CourseStep[] {
	const info = topicInfo(l.kind);
	const levels = info.levels.filter((_, i) => info.levelAfter[i] === l.lesson);
	return [{ type: 'lesson', ...l }, ...levels.map((level) => ({ type: 'practice' as const, kind: l.kind, level }))];
}

const stage = (name: string, goal: string, lessons: readonly CourseLesson[]): Stage => ({ name, goal, lessons, steps: lessons.flatMap(stepsAfter) });

export const STAGES: readonly Stage[] = [
	stage(
		'Beginner',
		'Find and name every key; read notes in both clefs; count rhythms.',
		[...of('keyboard'), ...of('reading'), ...of('rhythm')],
	),
	stage(
		'Elementary',
		'Build every major and minor scale; know every key signature.',
		[...of('scales'), ...of('ear', ['high-low', 'steps-leaps']), ...of('keys')],
	),
	stage(
		'Intermediate',
		'Measure any interval; build and name any chord.',
		[...of('intervals'), ...of('ear', ['intervals']), ...of('chords'), ...of('ear', ['triads'])],
	),
	stage(
		'Advanced',
		'Hear and use harmony: function, cadences, progressions, chromatic chords, modes.',
		[...of('harmony'), ...of('ear', ['sevenths']), ...of('modes'), ...of('ear', ['scales'])],
	),
];

export const COURSE: readonly CourseLesson[] = STAGES.flatMap((s) => s.lessons);
export const STEPS: readonly CourseStep[] = STAGES.flatMap((s) => s.steps);

export function sameStep(a: CourseStep, b: CourseStep): boolean {
	if (a.type === 'lesson') return b.type === 'lesson' && a.kind === b.kind && a.lesson === b.lesson;
	return b.type === 'practice' && a.kind === b.kind && a.level === b.level;
}

/** The first step not done yet, in course order (null: all done) */
export function nextStep(isDone: (s: CourseStep) => boolean): CourseStep | null {
	return STEPS.find((s) => !isDone(s)) ?? null;
}

/** The first step after `step` in course order that isn't done yet (null: none) */
export function nextStepAfter(step: CourseStep, isDone: (s: CourseStep) => boolean): CourseStep | null {
	const i = STEPS.findIndex((s) => sameStep(s, step));
	return STEPS.slice(i + 1).find((s) => !isDone(s)) ?? null;
}

export function courseLessonDef(l: CourseLesson): LessonDef {
	const def = lessonDef(l.kind, l.lesson);
	if (!def) throw new Error(`No lesson ${l.kind}/${l.lesson}`);
	return def;
}
