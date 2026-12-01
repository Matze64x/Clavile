import { topicInfo } from '../../src/course/catalog';
/**
 * Test data: fixed rounds, rounds that carry a readable name (for sync and merge scenarios), and
 * seeded random data and edits (for property tests).
 */
import { addRound, addSong, completeLesson, deleteRound, deleteSong, updateSong, EMPTY_DATA, setPreferences, setSetting, updateRound, type ClavileData, type Round, type Id, type UtcSeconds } from '../../src/core';
import { Random } from '../../src/course/random';

/** Two fixed rounds: keyboard (rank 1) and scales (rank 2) */
export const ROUND_A = topicInfo('keyboard').generate(1, 1).questions;
export const ROUND_B = topicInfo('scales').generate(2, 2).questions;
export const START = '';

// A round's "name" (for readable scenarios) is kept in its hint count: each name gets a number
const names: string[] = [];
function code(name: string): number {
	let i = names.indexOf(name);
	if (i === -1) i = names.push(name) - 1;
	return i + 1;
}

export function nameOf(round: Round): string {
	return names[round.hints - 1] ?? `#${round.hints}`;
}

export function addNamed(data: ClavileData, name: string, now: UtcSeconds): ClavileData {
	const added = addRound(data, { kind: 'keyboard', level: 4, questions: ROUND_A, progress: START }, now);
	return updateRound(added.data, added.id, { hints: code(name) }, now);
}

export function rename(data: ClavileData, id: Id, name: string, now: UtcSeconds): ClavileData {
	return updateRound(data, id, { hints: code(name) }, now);
}

export function findNamed(data: ClavileData, name: string): Round {
	return data.rounds.find((g) => nameOf(g) === name)!;
}

/** A move in a round: one more question answered (right or not), until the round is complete */
function randomMove(round: Round, random: Random): string {
	const total = (JSON.parse(round.questions) as unknown[]).length;
	if (round.progress.length >= total) return round.progress.slice(0, -1);
	return round.progress + random.pick(['+', '-']);
}

/** Seeded random data: a few rounds in various states */
export function randomData(seed: number): ClavileData {
	const random = new Random(seed);
	let data = EMPTY_DATA;
	const count = random.int(5);
	for (let i = 0; i < count; i++) data = randomEdit(data, seed * 100 + i);
	return data;
}

/** A seeded random change: add, play, finish or delete a round, change a setting, complete a lesson */
export function randomEdit(data: ClavileData, seed: number): ClavileData {
	const random = new Random(seed);
	const now = (1_800_000_000 + random.int(1000)) as UtcSeconds;
	if (random.next() < 0.15) return randomSongEdit(data, random, now);
	const r = random.next();
	const round = data.rounds.length ? random.pick(data.rounds) : null;
	if (!round || r < 0.25) return addRound(data, randomNew(random), now).data;
	if (r < 0.6) return updateRound(data, round.id, { progress: randomMove(round, random) }, now);
	if (r < 0.7) return updateRound(data, round.id, { finished: now, hints: round.hints + random.int(2) }, now);
	if (r < 0.82) return deleteRound(data, round.id);
	const kind = random.pick(['keyboard', 'scales'] as const);
	if (r < 0.92) {
		const def = random.pick(topicInfo(kind).settings);
		return setSetting(data, kind, def.key, random.pick(def.options).value, now);
	}
	if (r < 0.96) return completeLesson(data, kind, random.pick(topicInfo(kind).lessons.slice(0, 4)), now);
	return setPreferences(data, { dayStart: random.pick([0, 120, 240]), weekStart: random.pick([1, 7] as const) }, now);
}

/** Add a song, change its notes or title, or delete it */
function randomSongEdit(data: ClavileData, random: Random, now: UtcSeconds): ClavileData {
	const song = data.songs.length ? random.pick(data.songs) : null;
	const r = random.next();
	const notes = () => Array.from({ length: random.int(4) }, () => ({ key: 60 + random.int(12), start: random.int(8) * 6, length: 6 * (1 + random.int(4)), color: random.int(3) }));
	if (!song || r < 0.35) return addSong(data, { title: `Song ${random.int(100)}`, tempo: 100, meter: { top: 4, bottom: 4 }, notes: notes() }, now).data;
	if (r < 0.7) return updateSong(data, song.id, { notes: [...song.notes, ...notes()] }, now);
	if (r < 0.85) return updateSong(data, song.id, { title: `Renamed ${random.int(100)}`, tempo: 60 + random.int(100) }, now);
	return deleteSong(data, song.id);
}

function randomNew(random: Random) {
	const scales = random.next() < 0.5;
	return { kind: scales ? ('scales' as const) : ('keyboard' as const), level: random.pick(topicInfo(scales ? 'scales' : 'keyboard').levels), questions: scales ? ROUND_B : ROUND_A, progress: START };
}
