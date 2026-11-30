/** Course steps as the learning plan and the topic pages list them (`LearnPath`). */
import { isStepDone, levelRecord, type ClavileData } from '../../core';
import { topicInfo, type TopicKind } from '../../course/catalog';
import { courseLessonDef, type CourseStep } from '../../course/plan';
import { levelText } from '../display';
import type { PathItem } from '../ui/LearnPath.svelte';

/** An id for a step in a list: "lesson/keyboard/octaves", "practice/keyboard/2" */
export function stepId(step: CourseStep): string {
	return step.type === 'lesson' ? `lesson/${step.kind}/${step.lesson}` : `practice/${step.kind}/${step.level}`;
}

export function stepOfId(id: string): CourseStep {
	const [type, kind, rest] = id.split('/') as ['lesson' | 'practice', TopicKind, string];
	return type === 'lesson' ? { type, kind, lesson: rest } : { type, kind, level: Number(rest) };
}

/** What a practice step asks, e.g. "White keys by name" */
export function practiceText(kind: TopicKind, level: number): string {
	const info = topicInfo(kind);
	return info.levelTexts[info.levels.indexOf(level)]!;
}

/** A step in a list; `withTopic`: its topic's name too (the plan mixes topics); practice says how the last round went */
export function pathItem(data: ClavileData, step: CourseStep, withTopic: boolean): PathItem {
	const topic = withTopic ? `${topicInfo(step.kind).name} · ` : '';
	if (step.type === 'lesson') {
		const def = courseLessonDef(step);
		return { id: stepId(step), name: def.title, summary: `${topic}${def.summary}` };
	}
	const last = levelRecord(data, step.kind, step.level).recent[0];
	return { id: stepId(step), name: `Practice: ${practiceText(step.kind, step.level)}`, summary: `${topic}${levelText(step.level)}${last === undefined ? '' : ` · last round ${last}/10`}`, practice: true };
}

export function isDoneId(data: ClavileData, id: string): boolean {
	return isStepDone(data, stepOfId(id));
}
