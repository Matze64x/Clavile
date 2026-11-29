import { gameInfo } from '../../src/games/catalog';
/**
 * Test data: fixed puzzles, games that carry a readable name (for sync and merge scenarios), and
 * seeded random data and edits (for property tests).
 */
import { addGame, completeLesson, deleteGame, EMPTY_DATA, setPreferences, setSetting, updateGame, type ClavileData, type Game, type Id, type UtcSeconds } from '../../src/core';
import { Random } from '../../src/games/random';

/** Two fixed rounds: keyboard (rank 1) and scales (rank 2) */
export const ROUND_A = gameInfo('keyboard').generate(1, 1).puzzle;
export const ROUND_B = gameInfo('scales').generate(2, 2).puzzle;
export const START = '';

// A game's "name" (for readable scenarios) is kept in its hint count: each name gets a number
const names: string[] = [];
function code(name: string): number {
	let i = names.indexOf(name);
	if (i === -1) i = names.push(name) - 1;
	return i + 1;
}

export function nameOf(game: Game): string {
	return names[game.hints - 1] ?? `#${game.hints}`;
}

export function addNamed(data: ClavileData, name: string, now: UtcSeconds): ClavileData {
	const added = addGame(data, { kind: 'keyboard', level: 4, puzzle: ROUND_A, progress: START }, now);
	return updateGame(added.data, added.id, { hints: code(name) }, now);
}

export function rename(data: ClavileData, id: Id, name: string, now: UtcSeconds): ClavileData {
	return updateGame(data, id, { hints: code(name) }, now);
}

export function findNamed(data: ClavileData, name: string): Game {
	return data.games.find((g) => nameOf(g) === name)!;
}

/** A move in a round: one more question answered (right or not), until the round is complete */
function randomMove(game: Game, random: Random): string {
	const total = (JSON.parse(game.puzzle) as { questions: unknown[] }).questions.length;
	if (game.progress.length >= total) return game.progress.slice(0, -1);
	return game.progress + random.pick(['+', '-']);
}

/** Seeded random data: a few games in various states */
export function randomData(seed: number): ClavileData {
	const random = new Random(seed);
	let data = EMPTY_DATA;
	const count = random.int(5);
	for (let i = 0; i < count; i++) data = randomEdit(data, seed * 100 + i);
	return data;
}

/** A seeded random change: add, play, finish or delete a game, change a setting, complete a lesson */
export function randomEdit(data: ClavileData, seed: number): ClavileData {
	const random = new Random(seed);
	const now = (1_800_000_000 + random.int(1000)) as UtcSeconds;
	const r = random.next();
	const game = data.games.length ? random.pick(data.games) : null;
	if (!game || r < 0.25) return addGame(data, randomNew(random), now).data;
	if (r < 0.6) return updateGame(data, game.id, { progress: randomMove(game, random) }, now);
	if (r < 0.7) return updateGame(data, game.id, { finished: now, hints: game.hints + random.int(2) }, now);
	if (r < 0.82) return deleteGame(data, game.id);
	const kind = random.pick(['keyboard', 'scales'] as const);
	if (r < 0.92) {
		const def = random.pick(gameInfo(kind).settings);
		return setSetting(data, kind, def.key, random.pick(def.options).value, now);
	}
	if (r < 0.96) return completeLesson(data, kind, random.pick(gameInfo(kind).lessons.slice(0, 4)), now);
	return setPreferences(data, { dayStart: random.pick([0, 120, 240]), weekStart: random.pick([1, 7] as const) }, now);
}

function randomNew(random: Random) {
	const scales = random.next() < 0.5;
	return { kind: scales ? ('scales' as const) : ('keyboard' as const), level: random.pick(gameInfo(scales ? 'scales' : 'keyboard').levels), puzzle: scales ? ROUND_B : ROUND_A, progress: START };
}
