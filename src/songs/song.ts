/**
 * A song's notes, as a piano roll has them: each note a key, a start and a length, counted in ticks
 * (`PPQ` to a quarter note: sixteenths, 32nds and triplets all come out whole), and a color the
 * user picks (to tell hands or voices apart). Tempo and time signature are the song's.
 * Platform-free, like `src/core`.
 */
import { barLength, beatUnit, lengthOf, type TimeSignature } from '../music/rhythm';
import type { Midi } from '../music/notes';

/** Ticks per quarter note (a 32nd is 3, an eighth triplet 8) */
export const PPQ = 24;
/** Ticks per 32nd note (the unit of `music/rhythm`) */
const TICKS_PER_32ND = PPQ / 8;

/** The piano's keys: A0 to C8 */
export const LOWEST_KEY: Midi = 21;
export const HIGHEST_KEY: Midi = 108;

/** Colors a note can have (indices into the palette, `lib/songs/colors.ts`) */
export const COLOR_COUNT = 8;
/** The colors' names (the editor's, and the tracks' in MIDI files: `midi.ts`) */
export const COLOR_NAMES: readonly string[] = ['Gold', 'Blue', 'Green', 'Red', 'Purple', 'Teal', 'Orange', 'Gray'];
/** Limits that keep a song sane (and its data small enough to sync) */
export const MAX_NOTES = 20_000;
export const MAX_MEASURES = 2_000;
export const MAX_TITLE = 100;
export const MIN_TEMPO = 20;
export const MAX_TEMPO = 400;
export const DEFAULT_TEMPO = 100;
export const DEFAULT_METER: TimeSignature = Object.freeze({ top: 4, bottom: 4 });
/** Time signatures offered: top 1–16 over 2, 4, 8 or 16 */
export const METER_BOTTOMS: readonly number[] = [2, 4, 8, 16];
export const MAX_METER_TOP = 16;

export interface SongNote {
	readonly key: Midi;
	/** Ticks from the song's start */
	readonly start: number;
	/** In ticks, at least 1 */
	readonly length: number;
	/** 0 … COLOR_COUNT - 1 */
	readonly color: number;
}

export function isMeter(value: unknown): value is TimeSignature {
	if (typeof value !== 'object' || value === null) return false;
	const { top, bottom } = value as TimeSignature;
	return Number.isInteger(top) && top >= 1 && top <= MAX_METER_TOP && METER_BOTTOMS.includes(bottom);
}

export function isTempo(value: unknown): value is number {
	return typeof value === 'number' && Number.isInteger(value) && value >= MIN_TEMPO && value <= MAX_TEMPO;
}

/** A measure's length in ticks */
export function measureTicks(meter: TimeSignature): number {
	return barLength(meter) * TICKS_PER_32ND;
}

/** A beat's length in ticks (dotted in compound meters: 6/8 has two beats of three eighths) */
export function beatTicks(meter: TimeSignature): number {
	return lengthOf(beatUnit(meter)) * TICKS_PER_32ND;
}

/** The largest start a note may have */
export function maxTick(meter: TimeSignature): number {
	return MAX_MEASURES * measureTicks(meter);
}

export function isSongNote(n: SongNote, meter: TimeSignature): boolean {
	const int = Number.isInteger;
	return (
		int(n.key) && n.key >= LOWEST_KEY && n.key <= HIGHEST_KEY &&
		int(n.start) && n.start >= 0 && int(n.length) && n.length >= 1 && n.start + n.length <= maxTick(meter) &&
		int(n.color) && n.color >= 0 && n.color < COLOR_COUNT
	);
}

/** Start, then key, length and color: the stored order (so equal songs give equal text) */
export function compareNotes(a: SongNote, b: SongNote): number {
	return a.start - b.start || a.key - b.key || a.length - b.length || a.color - b.color;
}

/** The notes sorted, without exact duplicates (same key, start, length and color) */
export function normalizeNotes(notes: readonly SongNote[]): SongNote[] {
	const sorted = [...notes].sort(compareNotes);
	return sorted.filter((n, i) => i === 0 || compareNotes(n, sorted[i - 1]!) !== 0);
}

/** Where the last note ends (0 without notes) */
export function songEnd(notes: readonly SongNote[]): number {
	return notes.reduce((end, n) => Math.max(end, n.start + n.length), 0);
}

/** How many measures the notes fill (at least 1) */
export function measureCount(notes: readonly SongNote[], meter: TimeSignature): number {
	return Math.max(1, Math.ceil(songEnd(notes) / measureTicks(meter)));
}

/** Seconds per tick at a tempo (quarter notes per minute) */
export function secondsPerTick(tempo: number): number {
	return 60 / tempo / PPQ;
}

/** The lowest and highest key used (null without notes) */
export function keyRange(notes: readonly SongNote[]): { low: Midi; high: Midi } | null {
	if (!notes.length) return null;
	let [low, high] = [HIGHEST_KEY, LOWEST_KEY];
	for (const n of notes) [low, high] = [Math.min(low, n.key), Math.max(high, n.key)];
	return { low, high };
}

/** Note lengths offered in the editor, in ticks */
export const LENGTHS = [
	{ name: 'Whole', ticks: PPQ * 4 },
	{ name: 'Half', ticks: PPQ * 2 },
	{ name: 'Quarter', ticks: PPQ },
	{ name: 'Eighth', ticks: PPQ / 2 },
	{ name: 'Sixteenth', ticks: PPQ / 4 },
] as const;

/** Grids notes snap to, in ticks */
export const GRIDS = [
	{ name: '1/4', ticks: PPQ },
	{ name: '1/8', ticks: PPQ / 2 },
	{ name: '1/16', ticks: PPQ / 4 },
	{ name: '1/32', ticks: PPQ / 8 },
	{ name: '1/8 triplets', ticks: PPQ / 3 },
	{ name: '1/16 triplets', ticks: PPQ / 6 },
] as const;
