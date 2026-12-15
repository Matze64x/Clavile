/**
 * Every topic's drills and lessons: rounds parse back, have one right option, and every key the
 * player must play is on the piano the question shows.
 */
import { describe, expect, it } from 'vitest';
import { TOPICS, randomChoice, topicInfo } from '../../src/course/catalog';
import { COURSE, STAGES, STEPS, nextStep, nextStepAfter } from '../../src/course/plan';
import { answerKeys, isQuestion, parseQuestions, pianoRange, sequenceState, isRightKey, isRightChord, type Question } from '../../src/course/quiz';

function checkQuestion(q: Question, where: string): void {
	expect(isQuestion(JSON.parse(JSON.stringify(q))), `${where}: valid`).toBe(true);
	expect(q.prompt.length, `${where}: prompt`).toBeGreaterThan(0);
	expect(q.explain.length, `${where}: explanation`).toBeGreaterThan(0);
	expect(q.explain, `${where}: no undefined in text`).not.toMatch(/undefined|NaN|\[object/);
	expect(q.prompt, `${where}: no undefined in text`).not.toMatch(/undefined|NaN|\[object/);
	const a = q.answer;
	if (a.type === 'choice') {
		expect(new Set(a.options).size, `${where}: distinct options ${a.options.join(' | ')}`).toBe(a.options.length);
		expect(a.options.length, `${where}: options`).toBeGreaterThanOrEqual(2);
		return;
	}
	expect(q.noPiano, `${where}: a piano answer needs the piano`).not.toBe(true);
	const [low, high] = pianoRange(q);
	for (const k of answerKeys(a)) {
		expect(k >= low && k <= high, `${where}: key ${k} on the piano ${low}–${high}`).toBe(true);
	}
	// the answer's own keys are accepted
	if (a.type === 'key') expect(isRightKey(a, a.key)).toBe(true);
	if (a.type === 'keys') expect(sequenceState(a, a.keys)).toBe('done');
	if (a.type === 'chord') expect(isRightChord(a, a.keys), `${where}: its own keys play the chord`).toBe(true);
}

describe('drills', () => {
	for (const info of TOPICS) {
		it(`${info.name}: every level makes valid rounds`, () => {
			for (const level of info.levels) {
				for (let seed = 1; seed <= 25; seed++) {
					const { questions, progress } = info.generate(level, seed);
					expect(info.isValidQuestions(questions)).toBe(true);
					expect(info.isValidProgress(progress, questions)).toBe(true);
					parseQuestions(questions)!.forEach((q, i) => checkQuestion(q, `${info.kind} ${level} #${seed}.${i}: ${q.prompt}`));
				}
			}
		});
	}

	it('every level explains its questions in full (the ⓘ beside a round’s prompt)', () => {
		for (const info of TOPICS) {
			expect(info.levelHows.length, info.kind).toBe(info.levels.length);
			for (const how of info.levelHows) {
				expect(how.length, `${info.kind}: ${how}`).toBeGreaterThan(40);
				expect(how.split('**').length % 2, `${info.kind}: balanced ** in ${how}`).toBe(1);
			}
		}
	});

	it('rounds are deterministic by seed', () => {
		for (const info of TOPICS) expect(info.generate(info.levels[0]!, 7).questions).toBe(info.generate(info.levels[0]!, 7).questions);
	});

	it('progress is a sign per answered question', () => {
		const info = topicInfo('keyboard');
		const { questions } = info.generate(1, 1);
		expect(info.isValidProgress('+-+', questions)).toBe(true);
		expect(info.isValidProgress('+x', questions)).toBe(false);
		expect(info.isValidProgress('+'.repeat(11), questions)).toBe(false);
	});
});

describe('lessons', () => {
	for (const info of TOPICS) {
		it(`${info.name}: lessons are complete and their tasks valid`, () => {
			expect(info.lessonDefs.length).toBeGreaterThan(0);
			expect(new Set(info.lessons).size).toBe(info.lessons.length);
			for (const lesson of info.lessonDefs) {
				expect(lesson.pages.length, lesson.id).toBeGreaterThan(0);
				expect(lesson.pages.some((p) => p.task), `${lesson.id} has a task`).toBe(true);
				lesson.pages.forEach((page, i) => {
					expect(page.text.join(' '), `${lesson.id} p${i}`).not.toMatch(/undefined|NaN/);
					if (page.task) checkQuestion(page.task, `${info.kind}/${lesson.id} page ${i}`);
				});
			}
		});
	}
});

describe('course', () => {
	it('holds every lesson exactly once', () => {
		const keys = COURSE.map((l) => `${l.kind}/${l.lesson}`);
		expect(new Set(keys).size).toBe(keys.length);
		const all = TOPICS.flatMap((g) => g.lessons.map((l) => `${g.kind}/${l}`));
		expect([...keys].sort()).toEqual([...all].sort());
		expect(STAGES).toHaveLength(4);
	});

	it('practices each level once, right after the lesson that teaches it', () => {
		const practice = STEPS.filter((s) => s.type === 'practice').map((s) => `${s.kind}/${s.level}`);
		expect(new Set(practice).size).toBe(practice.length);
		expect([...practice].sort()).toEqual(TOPICS.flatMap((g) => g.levels.map((l) => `${g.kind}/${l}`)).sort());
		STEPS.forEach((step, i) => {
			if (step.type !== 'practice') return;
			const info = topicInfo(step.kind);
			const after = info.levelAfter[info.levels.indexOf(step.level)];
			// the lesson, then only practice of it up to here
			const lesson = STEPS.slice(0, i).findLastIndex((s) => s.type === 'lesson');
			expect(STEPS[lesson]).toEqual({ type: 'lesson', kind: step.kind, lesson: after });
		});
		expect(STEPS.slice(0, 3)).toEqual([
			{ type: 'lesson', kind: 'keyboard', lesson: 'black-groups' },
			{ type: 'lesson', kind: 'keyboard', lesson: 'white-names' },
			{ type: 'practice', kind: 'keyboard', level: 1 },
		]);
	});

	it('picks mixed practice among the taught levels if there are any', () => {
		for (let i = 0; i < 20; i++) expect(randomChoice(1, Math.random, (c) => c.kind === 'reading')).toEqual({ kind: 'reading', level: 1 });
		expect(randomChoice(1, () => 0, () => false)).not.toBeNull();
	});

	it('goes on with the first step not done, across topics', () => {
		const none = () => false;
		expect(nextStep(none)).toEqual(STEPS[0]);
		expect(nextStepAfter({ type: 'lesson', kind: 'keyboard', lesson: 'accidentals' }, none)).toEqual({ type: 'practice', kind: 'keyboard', level: 2 });
		// done steps are passed over
		const isDone = (s: (typeof STEPS)[number]) => s.kind === 'keyboard' && s.type === 'practice';
		expect(nextStepAfter({ type: 'lesson', kind: 'keyboard', lesson: 'accidentals' }, isDone)).toEqual({ type: 'lesson', kind: 'reading', lesson: 'treble' });
		expect(nextStepAfter(STEPS.at(-1)!, none)).toBeNull();
	});
});
