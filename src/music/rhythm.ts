/**
 * Rhythm: note values and time signatures. Durations are counted in 32nd notes (a quarter is 8,
 * a dotted eighth 6). Triplets aren't modelled: their lessons ask about them in words.
 */

export type NoteValue = 'whole' | 'half' | 'quarter' | 'eighth' | 'sixteenth';

export const NOTE_VALUES: readonly NoteValue[] = ['whole', 'half', 'quarter', 'eighth', 'sixteenth'];

/** In 32nds */
const LENGTH: Readonly<Record<NoteValue, number>> = { whole: 32, half: 16, quarter: 8, eighth: 4, sixteenth: 2 };

/** A note or rest in a rhythm */
export interface RhythmItem {
	readonly value: NoteValue;
	readonly dotted?: boolean;
	readonly rest?: boolean;
}

/** The length in 32nds (a dot adds half the value) */
export function lengthOf(item: Pick<RhythmItem, 'value' | 'dotted'>): number {
	const base = LENGTH[item.value];
	return item.dotted ? base * 1.5 : base;
}

/** How many beats an item lasts, for a beat of `beat` (a note value, possibly dotted: see `beatUnit`) */
export function beatsOf(item: Pick<RhythmItem, 'value' | 'dotted'>, beat: Pick<RhythmItem, 'value' | 'dotted'>): number {
	return lengthOf(item) / lengthOf(beat);
}

export interface TimeSignature {
	readonly top: number;
	/** 1, 2, 4, 8 or 16 */
	readonly bottom: number;
}

const BOTTOM_VALUE: Readonly<Record<number, NoteValue>> = { 1: 'whole', 2: 'half', 4: 'quarter', 8: 'eighth', 16: 'sixteenth' };

/** Compound meters: 6, 9 or 12 of eighths (or quarters, sixteenths): beats are dotted, split in three */
export function isCompound(ts: TimeSignature): boolean {
	return [6, 9, 12].includes(ts.top) && ts.bottom >= 4;
}

/** Beats per bar: the top number, or a third of it in compound meters */
export function beatsPerBar(ts: TimeSignature): number {
	return isCompound(ts) ? ts.top / 3 : ts.top;
}

/** The note that is one beat (dotted in compound meters) */
export function beatUnit(ts: TimeSignature): RhythmItem {
	const value = BOTTOM_VALUE[ts.bottom];
	if (!value) throw new Error(`No beat for /${ts.bottom}`);
	if (!isCompound(ts)) return { value };
	// three of the bottom value make a dotted note one value longer
	return { value: NOTE_VALUES[NOTE_VALUES.indexOf(value) - 1]!, dotted: true };
}

/** A bar's length in 32nds */
export function barLength(ts: TimeSignature): number {
	return ts.top * (32 / ts.bottom);
}

export type MeterKind = 'duple' | 'triple' | 'quadruple';

export function meterKind(ts: TimeSignature): MeterKind | null {
	return ({ 2: 'duple', 3: 'triple', 4: 'quadruple' } as Partial<Record<number, MeterKind>>)[beatsPerBar(ts)] ?? null;
}

/** "simple triple", "compound duple" */
export function meterName(ts: TimeSignature): string {
	return `${isCompound(ts) ? 'compound' : 'simple'} ${meterKind(ts) ?? `${beatsPerBar(ts)}-beat`}`;
}

/** "dotted quarter note", "eighth rest" */
export function valueName(item: RhythmItem): string {
	return `${item.dotted ? 'dotted ' : ''}${item.value} ${item.rest ? 'rest' : 'note'}`;
}

export function totalLength(items: readonly RhythmItem[]): number {
	return items.reduce((sum, item) => sum + lengthOf(item), 0);
}

const FRACTIONS: readonly [number, string][] = [[1 / 4, '¼'], [1 / 3, '⅓'], [1 / 2, '½'], [2 / 3, '⅔'], [3 / 4, '¾'], [1 / 6, '⅙'], [5 / 6, '⅚']];

/** Beats as text: 1, 1½, ½, ⅓ (compound meters) … */
export function beatsText(beats: number): string {
	const whole = Math.floor(beats + 1e-9);
	const fraction = beats - whole;
	if (Math.abs(fraction) < 1e-9) return String(whole);
	const sign = FRACTIONS.find(([f]) => Math.abs(f - fraction) < 1e-9)?.[1];
	if (!sign) return String(Math.round(beats * 100) / 100);
	return whole ? `${whole}${sign}` : sign;
}
