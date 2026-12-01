/**
 * Editing notes as the note editor (a piano roll) does: notes carry an id while edited (so a
 * selection survives sorting), and moving, stretching, transposing and pasting keep every note on
 * the piano and inside the song. Pure functions, platform-free.
 */
import { HIGHEST_KEY, LOWEST_KEY, normalizeNotes, type SongNote } from './song';

export interface RollNote extends SongNote {
	readonly id: number;
}

let nextId = 1;

/** A fresh id for a note being edited */
export function noteId(): number {
	return nextId++;
}

export function withIds(notes: readonly SongNote[]): RollNote[] {
	return notes.map((n) => ({ ...n, id: noteId() }));
}

/** The notes as stored: sorted, without ids or exact duplicates */
export function withoutIds(notes: readonly RollNote[]): SongNote[] {
	return normalizeNotes(notes.map(({ key, start, length, color }) => ({ key, start, length, color })));
}

/** To the nearest multiple of `grid` */
export function snap(tick: number, grid: number): number {
	return Math.round(tick / grid) * grid;
}

/** Down to a multiple of `grid` */
export function snapDown(tick: number, grid: number): number {
	return Math.floor(tick / grid) * grid;
}

/**
 * Moves the chosen notes by `ticks` and `keys`, as far as they can go: none starts before the
 * song's start, ends after `maxTick` or leaves the piano. Returns the deltas used.
 */
export function moveNotes(notes: readonly RollNote[], ids: ReadonlySet<number>, ticks: number, keys: number, maxTick: number): { notes: RollNote[]; ticks: number; keys: number } {
	const chosen = notes.filter((n) => ids.has(n.id));
	if (!chosen.length) return { notes: [...notes], ticks: 0, keys: 0 };
	const minStart = Math.min(...chosen.map((n) => n.start));
	const maxEnd = Math.max(...chosen.map((n) => n.start + n.length));
	const minKey = Math.min(...chosen.map((n) => n.key));
	const maxKey = Math.max(...chosen.map((n) => n.key));
	const dt = Math.max(-minStart, Math.min(ticks, maxTick - maxEnd));
	const dk = Math.max(LOWEST_KEY - minKey, Math.min(keys, HIGHEST_KEY - maxKey));
	return { notes: notes.map((n) => (ids.has(n.id) ? { ...n, start: n.start + dt, key: n.key + dk } : n)), ticks: dt, keys: dk };
}

/** Makes the chosen notes longer (or shorter) by `ticks`, each at least `minLength` and inside the song */
export function stretchNotes(notes: readonly RollNote[], ids: ReadonlySet<number>, ticks: number, minLength: number, maxTick: number): RollNote[] {
	return notes.map((n) => (ids.has(n.id) ? { ...n, length: Math.max(Math.min(minLength, n.length), Math.min(n.length + ticks, maxTick - n.start)) } : n));
}

/** Gives the chosen notes a length */
export function setLength(notes: readonly RollNote[], ids: ReadonlySet<number>, length: number, maxTick: number): RollNote[] {
	return notes.map((n) => (ids.has(n.id) ? { ...n, length: Math.max(1, Math.min(length, maxTick - n.start)) } : n));
}

export function setColor(notes: readonly RollNote[], ids: ReadonlySet<number>, color: number): RollNote[] {
	return notes.map((n) => (ids.has(n.id) ? { ...n, color } : n));
}

/**
 * Copies of `copied` placed so the earliest starts at `at` (new ids), clipped to the song; returns
 * them to be added.
 */
export function placeCopies(copied: readonly SongNote[], at: number, maxTick: number): RollNote[] {
	if (!copied.length) return [];
	const first = Math.min(...copied.map((n) => n.start));
	return copied
		.map((n) => ({ key: n.key, start: n.start - first + at, length: n.length, color: n.color, id: noteId() }))
		.filter((n) => n.start < maxTick)
		.map((n) => ({ ...n, length: Math.min(n.length, maxTick - n.start) }));
}

/** The notes whose bar meets the rectangle (ticks and keys, both ends included) */
export function notesIn(notes: readonly RollNote[], from: number, to: number, lowKey: number, highKey: number): RollNote[] {
	return notes.filter((n) => n.key >= lowKey && n.key <= highKey && n.start < to && n.start + n.length > from);
}
