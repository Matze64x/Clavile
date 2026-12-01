/** The data: edits, the file format, merging and importing. */
import { describe, expect, it } from 'vitest';
import {
	addRound,
	addSong,
	deleteRound,
	deleteSong,
	updateSong,
	EMPTY_DATA,
	merge,
	parseClavile,
	planImport,
	serializeClavile,
	completeLesson,
	setPreferences,
	setSetting,
	settingsOf,
	updateRound,
	type ClavileData,
	type UtcSeconds,
} from '../../src/core';
import { addNamed, findNamed, ROUND_B, nameOf, randomData, randomEdit, rename, START, ROUND_A } from './random-data';

const T = 1_800_000_000 as UtcSeconds;
const at = (s: number) => (T + s) as UtcSeconds;
const names = (d: ClavileData) => d.rounds.map(nameOf).sort();

describe('edits', () => {
	it('adds, updates and deletes rounds, stamping changes', () => {
		const { data, id } = addRound(EMPTY_DATA, { kind: 'scales', level: 12, questions: ROUND_B, progress: START }, T);
		expect(data.rounds).toHaveLength(1);
		expect(data.rounds[0]).toMatchObject({ id, kind: 'scales', level: 12, hints: 0, started: T, finished: null, edited: T });
		const played = updateRound(data, id, { hints: 1 }, at(5));
		expect(played.rounds[0]).toMatchObject({ hints: 1, edited: at(5) });
		expect(updateRound(played, id, { hints: 1 }, at(9))).toBe(played);
		// a clock that is behind still stamps a change as later
		expect(updateRound(played, id, { hints: 2 }, T).rounds[0]!.edited).toBe(at(6));
		expect(deleteRound(played, id).rounds).toEqual([]);
	});

	it('keeps only the record’s own fields, and refuses an invalid finishing time', () => {
		const extra = { kind: 'keyboard', level: 4, questions: ROUND_A, progress: START, junk: 1 } as Parameters<typeof addRound>[1];
		const { data, id } = addRound(EMPTY_DATA, extra, T);
		expect(Object.keys(data.rounds[0]!).sort()).toEqual(['edited', 'finished', 'hints', 'id', 'kind', 'level', 'progress', 'questions', 'started']);
		expect(() => updateRound(data, id, { finished: 1.5 as UtcSeconds }, T)).toThrow();
	});

	it('refuses invalid rounds and progress', () => {
		expect(() => addRound(EMPTY_DATA, { kind: 'keyboard', level: 4, questions: '{"questions": []}', progress: START }, T)).toThrow();
		expect(() => addRound(EMPTY_DATA, { kind: 'keyboard', level: 4, questions: ROUND_A, progress: 'nonsense' }, T)).toThrow();
		const { data, id } = addRound(EMPTY_DATA, { kind: 'keyboard', level: 4, questions: ROUND_A, progress: START }, T);
		expect(() => updateRound(data, id, { hints: -1 }, T)).toThrow();
	});

	it('changes one topic’s settings', () => {
		const changed = setSetting(EMPTY_DATA, 'scales', 'labels', 'all', T);
		expect(settingsOf(changed, 'scales')).toEqual({ mistakes: 'retry', labels: 'all' });
		expect(settingsOf(changed, 'keyboard')).toEqual({ mistakes: 'retry', labels: 'none' });
		expect(setSetting(changed, 'scales', 'labels', 'all', at(1))).toBe(changed);
		expect(() => setSetting(EMPTY_DATA, 'scales', 'labels', 'sometimes', T)).toThrow();
	});

	it('completes lessons once', () => {
		const done = completeLesson(EMPTY_DATA, 'keyboard', 'steps', T);
		expect(done.lessons).toEqual([{ kind: 'keyboard', lesson: 'steps', completed: T }]);
		expect(completeLesson(done, 'keyboard', 'steps', at(1))).toBe(done);
		expect(() => completeLesson(EMPTY_DATA, 'keyboard', 'no-such-lesson', T)).toThrow();
	});
});

describe('file format', () => {
	it('round-trips random data exactly', () => {
		for (let seed = 1; seed <= 30; seed++) {
			let data = randomData(seed);
			for (let i = 0; i < 10; i++) data = randomEdit(data, seed * 50 + i);
			const text = serializeClavile(data);
			const parsed = parseClavile(text);
			expect(parsed.ok, `seed ${seed}`).toBe(true);
			if (parsed.ok) {
				expect(parsed.data).toEqual(data);
				expect(serializeClavile(parsed.data)).toBe(text);
			}
		}
	});



	it('still loads data written for another catalog: unknown lessons and settings are dropped, new settings get defaults', () => {
		const text = serializeClavile(completeLesson(setSetting(addNamed(EMPTY_DATA, 'x', T), 'scales', 'labels', 'none', T), 'keyboard', 'steps', T))
			.replace('"lesson": "steps"', '"lesson": "gone-lesson"')
			.replace('{"labels": "none", "mistakes": "retry"}', '{"labels": "none", "color": "red"}');
		const parsed = parseClavile(text);
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		expect(parsed.data.lessons).toEqual([]);
		expect(settingsOf(parsed.data, 'scales')).toEqual({ mistakes: 'retry', labels: 'none' });
		expect(parsed.warnings.map((w) => w.path).sort()).toEqual(['lessons[0].lesson', 'settings[0].values.color']);
	});

	it('reports problems with their location', () => {
		const data = addNamed(EMPTY_DATA, 'x', T);
		const text = serializeClavile(data);
		const broken = (from: string, to: string) => {
			const result = parseClavile(text.replace(from, to));
			return result.ok ? [] : result.errors.map((e) => e.path);
		};
		expect(broken('"kind": "keyboard"', '"kind": "chess"')).toEqual(['rounds[0].kind']);
		expect(broken('"level": 4', '"level": "insane"')).toEqual(['rounds[0].level']);
		expect(broken('"level": 4', '"level": 61')).toEqual(['rounds[0].level']);
		// (points the round doesn't offer (any more) are kept: the table may change between versions)
		expect(parseClavile(text.replace('"level": 4', '"level": 9')).ok).toBe(true);
		expect(broken('"level": 4', '"level": 4.5')).toEqual(['rounds[0].level']);
		expect(broken('"questions": "[', '"questions": "{')).toEqual(['rounds[0].questions']);
		expect(broken('"progress": ""', '"progress": "x"')).toEqual(['rounds[0].progress']);
		expect(broken('"hints": 1', '"hints": 0.5')).toEqual(['rounds[0].hints']);
		expect(broken('"version": 2', '"version": 3')).toEqual(['version']);
		expect(broken('"version": 2', '"version": 0')).toEqual(['version']);
		expect(broken('"dayStart": 0', '"dayStart": 45')).toEqual(['preferences.dayStart']);
		expect(parseClavile('not json').ok).toBe(false);
	});
});

describe('songs', () => {
	const fields = { title: ' Ode ', tempo: 96, meter: { top: 3, bottom: 4 }, notes: [{ key: 64, start: 24, length: 24, color: 1 }, { key: 62, start: 0, length: 24, color: 0 }, { key: 62, start: 0, length: 24, color: 0 }] };

	it('adds, changes and deletes songs, normalized and stamped', () => {
		const { data, id } = addSong(EMPTY_DATA, fields, T);
		expect(data.songs).toEqual([{ id, title: 'Ode', tempo: 96, meter: { top: 3, bottom: 4 }, notes: [{ key: 62, start: 0, length: 24, color: 0 }, { key: 64, start: 24, length: 24, color: 1 }], created: T, edited: T }]);
		expect(updateSong(data, id, { title: 'Ode' }, at(5))).toBe(data);
		const changed = updateSong(data, id, { tempo: 120 }, at(5));
		expect(changed.songs[0]).toMatchObject({ tempo: 120, edited: at(5) });
		expect(() => updateSong(data, id, { notes: [{ key: 120, start: 0, length: 1, color: 0 }] }, at(5))).toThrow();
		expect(() => updateSong(data, id, { notes: [{ key: 60, start: 0, length: 0, color: 0 }] }, at(5))).toThrow();
		expect(() => updateSong(data, id, { meter: { top: 4, bottom: 3 } }, at(5))).toThrow();
		expect(deleteSong(changed, id).songs).toEqual([]);
	});

	it('round-trips through the file, and reads version 1 as data without songs', () => {
		const data = addSong(addNamed(EMPTY_DATA, 'x', T), fields, T).data;
		const text = serializeClavile(data);
		expect(text).toContain('"meter": "3/4", "notes": [[62, 0, 24, 0], [64, 24, 24, 1]]');
		const parsed = parseClavile(text);
		expect(parsed.ok && parsed.data).toEqual(data);
		const old = parseClavile(text.replace('"version": 2', '"version": 1').replace(/,\n\t"songs": \[[^]*\]\n\}/, '\n}'));
		expect(old.ok && old.data.songs).toEqual([]);
		expect(old.ok && old.data.rounds).toEqual(data.rounds);
	});

	it('reports broken songs with their location', () => {
		const text = serializeClavile(addSong(EMPTY_DATA, fields, T).data);
		const broken = (from: string, to: string) => {
			const result = parseClavile(text.replace(from, to));
			return result.ok ? [] : result.errors.map((e) => e.path);
		};
		expect(broken('"meter": "3/4"', '"meter": "3/5"')).toEqual(['songs[0].meter']);
		expect(broken('"tempo": 96', '"tempo": 5')).toEqual(['songs[0].tempo']);
		expect(broken('[64, 24, 24, 1]', '[64, 24, 24, 9]')).toEqual(['songs[0].notes[1]']);
		expect(broken('[62, 0, 24, 0], [64, 24, 24, 1]', '[64, 24, 24, 1], [62, 0, 24, 0]')).toEqual(['songs[0].notes']);
		expect(broken('"title": "Ode"', '"title": " Ode"')).toEqual(['songs[0].title']);
	});

	it('merges songs by id: the later edit wins as a whole', () => {
		const { data: base, id } = addSong(EMPTY_DATA, fields, T);
		const ours = updateSong(base, id, { title: 'Ours' }, at(10));
		const theirs = addSong(updateSong(base, id, { tempo: 60 }, at(20)), { ...fields, title: 'New' }, at(21)).data;
		const result = merge(base, ours, theirs);
		expect(result.data.songs.map((s) => [s.title, s.tempo])).toEqual([['Ode', 60], ['New', 96]]);
		expect(result.conflicts.songs.map((c) => c.reason)).toEqual(['changed-on-both-sides']);
		expect(merge(base, theirs, ours).data).toEqual(result.data);
	});
});

describe('merge', () => {
	it('carries over changes and deletions from both sides', () => {
		let base = EMPTY_DATA;
		for (const n of ['a', 'b', 'c']) base = addNamed(base, n, T);
		const ours = rename(deleteRound(base, findNamed(base, 'a').id), findNamed(base, 'b').id, 'b ours', at(10));
		const theirs = addNamed(rename(base, findNamed(base, 'c').id, 'c theirs', at(10)), 'd', at(11));
		const result = merge(base, ours, theirs);
		expect(names(result.data)).toEqual(['b ours', 'c theirs', 'd']);
		expect(result.conflicts.rounds).toEqual([]);
	});

	it('takes the later version of a round changed on both sides, and keeps one deleted on one side but played on the other', () => {
		let base = EMPTY_DATA;
		for (const n of ['a', 'b']) base = addNamed(base, n, T);
		const [a, b] = [findNamed(base, 'a').id, findNamed(base, 'b').id];
		const ours = deleteRound(rename(base, a, 'a ours', at(20)), b);
		const theirs = rename(rename(base, a, 'a theirs', at(10)), b, 'b theirs', at(10));
		const result = merge(base, ours, theirs);
		expect(names(result.data)).toEqual(['a ours', 'b theirs']);
		expect(result.conflicts.rounds.map((c) => c.reason).sort()).toEqual(['changed-on-both-sides', 'deleted-and-changed']);
		// the same result whichever side merges
		expect(merge(base, theirs, ours).data).toEqual(result.data);
	});

	it('is stable: merging the result again with either side changes nothing', () => {
		for (let seed = 1; seed <= 40; seed++) {
			const base = randomData(seed);
			let [ours, theirs] = [base, base];
			for (let i = 0; i < 4; i++) {
				ours = randomEdit(ours, seed * 10 + i);
				theirs = randomEdit(theirs, seed * 10 + i + 5);
			}
			const result = merge(base, ours, theirs).data;
			expect(merge(base, theirs, ours).data, `seed ${seed}`).toEqual(result);
			expect(merge(ours, result, ours).data).toEqual(result);
			expect(merge(result, result, result).data).toEqual(result);
		}
	});

	it('merges the preferences field by field', () => {
		const ours = setPreferences(EMPTY_DATA, { dayStart: 240 }, at(1));
		const theirs = setPreferences(EMPTY_DATA, { weekStart: 7 }, at(2));
		expect(merge(EMPTY_DATA, ours, theirs).data.preferences).toEqual({ dayStart: 240, weekStart: 7, edited: at(2) });
		expect(() => setPreferences(EMPTY_DATA, { dayStart: 45 }, T)).toThrow();
	});

	it('is commutative and its result always reads back, with or without a base', () => {
		for (let seed = 1; seed <= 60; seed++) {
			const base = randomData(seed);
			let [ours, theirs] = [base, base];
			for (let i = 0; i < 5; i++) {
				ours = randomEdit(ours, seed * 20 + i);
				theirs = randomEdit(theirs, seed * 20 + i + 10);
			}
			for (const b of [base, null]) {
				const a = serializeClavile(merge(b, ours, theirs).data);
				expect(serializeClavile(merge(b, theirs, ours).data), `seed ${seed}`).toBe(a);
				expect(parseClavile(a).ok).toBe(true);
			}
		}
	});

	it('merges settings value by value, and combines completed lessons', () => {
		const base = setSetting(EMPTY_DATA, 'keyboard', 'labels', 'all', T);
		const ours = completeLesson(setSetting(base, 'keyboard', 'labels', 'none', at(1)), 'keyboard', 'octaves', at(1));
		const theirs = completeLesson(setSetting(setSetting(base, 'keyboard', 'mistakes', 'show', at(2)), 'scales', 'mistakes', 'show', at(2)), 'keyboard', 'octaves', at(3));
		const merged = merge(base, ours, theirs).data;
		expect(settingsOf(merged, 'keyboard')).toEqual({ mistakes: 'show', labels: 'none' });
		expect(settingsOf(merged, 'scales')).toEqual({ mistakes: 'show', labels: 'c' });
		expect(merged.lessons).toEqual([{ kind: 'keyboard', lesson: 'octaves', completed: at(1) }]);
		expect(merge(base, theirs, ours).data).toEqual(merged);
	});
});

describe('import', () => {
	it('doesn’t count settings changed back to the defaults as a change', () => {
		const back = setSetting(setSetting(EMPTY_DATA, 'keyboard', 'labels', 'all', T), 'keyboard', 'labels', 'none', at(1));
		expect(planImport(EMPTY_DATA, back).changes.settings).toBe(0);
		expect(planImport(EMPTY_DATA, setSetting(EMPTY_DATA, 'keyboard', 'labels', 'all', T)).changes.settings).toBe(1);
	});

	it('adds and updates rounds, never deletes', () => {
		const mine = addNamed(addNamed(EMPTY_DATA, 'mine', T), 'shared', T);
		const file = rename(deleteRound(mine, findNamed(mine, 'mine').id), findNamed(mine, 'shared').id, 'shared, played on', at(30));
		const plan = planImport(addNamed(mine, 'new here', at(1)), addNamed(file, 'from the file', at(2)));
		expect(names(plan.next)).toEqual(['from the file', 'mine', 'new here', 'shared, played on']);
		expect(plan.changes.rounds).toEqual({ added: 1, changed: 1, deleted: 0 });
	});
});
