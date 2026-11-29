/**
 * The learning plan (LEARNING-PLAN.md) as the app follows it: four stages, each a list of lessons
 * from several topics in the order they're taught. Ear training runs alongside from stage 2.
 * `tests/course/course.test.ts` checks that every lesson appears exactly once.
 */
import { topicInfo, lessonDef, type TopicKind } from './catalog';
import type { LessonDef } from './topic';

export interface CourseLesson {
	readonly kind: TopicKind;
	readonly lesson: string;
}

export interface Stage {
	readonly name: string;
	readonly goal: string;
	readonly lessons: readonly CourseLesson[];
}

/** All lessons of a topic, or some by id */
const of = (kind: TopicKind, ids?: readonly string[]): CourseLesson[] => (ids ?? topicInfo(kind).lessons).map((lesson) => ({ kind, lesson }));

export const STAGES: readonly Stage[] = [
	{
		name: 'Beginner',
		goal: 'Find and name every key; read notes in both clefs; count rhythms.',
		lessons: [...of('keyboard'), ...of('reading'), ...of('rhythm')],
	},
	{
		name: 'Elementary',
		goal: 'Build every major and minor scale; know every key signature.',
		lessons: [...of('scales'), ...of('ear', ['high-low', 'steps-leaps']), ...of('keys')],
	},
	{
		name: 'Intermediate',
		goal: 'Measure any interval; build and name any chord.',
		lessons: [...of('intervals'), ...of('ear', ['intervals']), ...of('chords'), ...of('ear', ['triads'])],
	},
	{
		name: 'Advanced',
		goal: 'Hear and use harmony: function, cadences, progressions, chromatic chords, modes.',
		lessons: [...of('harmony'), ...of('ear', ['sevenths']), ...of('modes'), ...of('ear', ['scales'])],
	},
];

export const COURSE: readonly CourseLesson[] = STAGES.flatMap((s) => s.lessons);

export function courseLessonDef(l: CourseLesson): LessonDef {
	const def = lessonDef(l.kind, l.lesson);
	if (!def) throw new Error(`No lesson ${l.kind}/${l.lesson}`);
	return def;
}

/** The lesson after this one in the course (null: the last) */
export function nextInCourse(kind: TopicKind, lesson: string): CourseLesson | null {
	const i = COURSE.findIndex((l) => l.kind === kind && l.lesson === lesson);
	return i >= 0 ? (COURSE[i + 1] ?? null) : null;
}

/** The first lesson not done yet, in course order (null: all done) */
export function nextUndone(isDone: (l: CourseLesson) => boolean): CourseLesson | null {
	return COURSE.find((l) => !isDone(l)) ?? null;
}
