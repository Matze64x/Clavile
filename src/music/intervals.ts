/**
 * Intervals: the distance between two notes, by number (letters counted, both ends included: C–E
 * is a 3rd) and quality (perfect, major, minor, augmented, diminished). The spelling decides the
 * name: C–D♯ is an augmented 2nd, C–E♭ a minor 3rd, though both are 3 half steps.
 */
import { isAccidental, midiOf, mod, note, staffStep, type Letter, type Note } from './notes';

export type Quality = 'd' | 'm' | 'M' | 'P' | 'A';

export interface Interval {
	/** 1 = unison, 8 = octave, 9 and up = compound */
	readonly number: number;
	readonly quality: Quality;
}

/** Half steps of the major or perfect interval of each simple number (1–7) */
const BASE = [0, 2, 4, 5, 7, 9, 11] as const;

/** Unisons, 4ths, 5ths (and octaves) are perfect; the others major or minor */
export function isPerfectNumber(number: number): boolean {
	return [0, 3, 4].includes(mod(number - 1, 7));
}

/** The simple number of an interval (a 10th → 3; an octave stays 8) */
export function simpleNumber(number: number): number {
	if (number <= 8) return number;
	const simple = mod(number - 1, 7) + 1;
	return simple === 1 ? 8 : simple;
}

function qualityOffset(number: number, quality: Quality): number | null {
	if (isPerfectNumber(number)) return ({ d: -1, P: 0, A: 1 } as Partial<Record<Quality, number>>)[quality] ?? null;
	return ({ d: -2, m: -1, M: 0, A: 1 } as Partial<Record<Quality, number>>)[quality] ?? null;
}

export function isValidInterval(i: Interval): boolean {
	return Number.isInteger(i.number) && i.number >= 1 && i.number <= 22 && qualityOffset(i.number, i.quality) !== null && !(i.number === 1 && i.quality === 'd');
}

/** Half steps an interval spans */
export function semitones(i: Interval): number {
	if (!isValidInterval(i)) throw new Error(`No ${i.quality}${i.number}`);
	const steps = i.number - 1;
	return Math.floor(steps / 7) * 12 + BASE[steps % 7]! + qualityOffset(i.number, i.quality)!;
}

/** The note an interval above `from` (null if it would need more than a double sharp or flat) */
export function above(from: Note, i: Interval): Note | null {
	const step = staffStep(from) + i.number - 1;
	const letter = mod(step, 7) as Letter;
	const octave = Math.floor(step / 7);
	const acc = midiOf(from) + semitones(i) - midiOf(note(letter, 0, octave));
	return isAccidental(acc) ? note(letter, acc, octave) : null;
}

/** The note an interval below `from` */
export function below(from: Note, i: Interval): Note | null {
	const step = staffStep(from) - (i.number - 1);
	const letter = mod(step, 7) as Letter;
	const octave = Math.floor(step / 7);
	const acc = midiOf(from) - semitones(i) - midiOf(note(letter, 0, octave));
	return isAccidental(acc) ? note(letter, acc, octave) : null;
}

/** The interval from the lower note up to the higher (by spelling; null if beyond augmented/diminished) */
export function between(a: Note, b: Note): Interval | null {
	const [low, high] = staffStep(a) < staffStep(b) || (staffStep(a) === staffStep(b) && midiOf(a) <= midiOf(b)) ? [a, b] : [b, a];
	const number = staffStep(high) - staffStep(low) + 1;
	const half = midiOf(high) - midiOf(low);
	for (const quality of ['P', 'M', 'm', 'A', 'd'] as const) {
		const i = { number, quality };
		if (isValidInterval(i) && semitones(i) === half) return i;
	}
	return null;
}

/**
 * The inversion: numbers add up to 9, major ↔ minor, augmented ↔ diminished (compound intervals are
 * reduced first). An augmented octave has none (it would be a diminished unison): null.
 */
export function invert(i: Interval): Interval | null {
	const number = simpleNumber(i.number);
	const quality = ({ d: 'A', m: 'M', M: 'm', P: 'P', A: 'd' } as const)[i.quality];
	const inverted = { number: 9 - number, quality };
	return isValidInterval(inverted) ? inverted : null;
}

const QUALITY_NAMES: Record<Quality, string> = { d: 'diminished', m: 'minor', M: 'major', P: 'perfect', A: 'augmented' };

export function ordinal(number: number): string {
	if (number === 1) return 'unison';
	if (number === 8) return 'octave';
	const teen = number % 100 >= 11 && number % 100 <= 13;
	const suffix = teen ? 'th' : (['th', 'st', 'nd', 'rd'][number % 10] ?? 'th');
	return `${number}${suffix}`;
}

/** "major 3rd", "perfect octave", "augmented 4th" */
export function intervalName(i: Interval): string {
	return `${QUALITY_NAMES[i.quality]} ${ordinal(i.number)}`;
}

/** "M3", "P8", "A4" */
export function intervalSymbol(i: Interval): string {
	return `${i.quality}${i.number}`;
}

/** Reads "M3", "P5", "A4", "m10" */
export function iv(symbol: string): Interval {
	const m = /^([dmMPA])(\d+)$/.exec(symbol);
	const parsed = m ? { quality: m[1] as Quality, number: Number(m[2]) } : null;
	if (!parsed || !isValidInterval(parsed)) throw new Error(`Not an interval: ${symbol}`);
	return parsed;
}

/** Reads a list: "P1 M3 P5" */
export function ivList(symbols: string): Interval[] {
	return symbols.split(' ').map(iv);
}
