/**
 * Notes: a spelled note (letter, accidental, octave) and its key on the piano (a MIDI number).
 *
 * Octaves follow scientific pitch notation: each octave starts at C, middle C is C4 (MIDI 60) and
 * the tuning A is A4 (MIDI 69, 440 Hz). The octave belongs to the *letter*: B♯3 is the same key as
 * C4, and C♭4 the same as B3.
 */

/** The seven letters, C = 0 … B = 6 (the order of the white keys from C) */
export type Letter = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;

/** Half steps from C to each letter's natural note */
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11] as const;

/** -2 double flat, -1 flat, 0 natural, 1 sharp, 2 double sharp */
export type Accidental = -2 | -1 | 0 | 1 | 2;

/** A pitch class with its spelling (no octave): e.g. E♭ */
export interface Spelling {
	readonly letter: Letter;
	readonly acc: Accidental;
}

/** A spelled note at a pitch: e.g. E♭4 */
export interface Note extends Spelling {
	readonly octave: number;
}

/** A key on the piano by its MIDI number (middle C = 60) */
export type Midi = number;

export const MIDDLE_C: Midi = 60;

/** The accidental signs, by `acc` + 2 */
const SIGNS = ['𝄫', '♭', '', '♯', '𝄪'] as const;
/** In plain text (parsing accepts both) */
const ASCII_SIGNS = ['bb', 'b', '', '#', '##'] as const;

export function mod(n: number, m: number): number {
	return ((n % m) + m) % m;
}

export function isLetter(n: number): n is Letter {
	return Number.isInteger(n) && n >= 0 && n <= 6;
}

export function isAccidental(n: number): n is Accidental {
	return Number.isInteger(n) && n >= -2 && n <= 2;
}

export function note(letter: Letter, acc: Accidental, octave: number): Note {
	return { letter, acc, octave };
}

/** The pitch class (0 = C … 11 = B) of a spelling */
export function pitchClass(s: Spelling): number {
	return mod(LETTER_PC[s.letter] + s.acc, 12);
}

export function midiOf(x: Note): Midi {
	return 12 * (x.octave + 1) + LETTER_PC[x.letter] + x.acc;
}

/** Which octave a key's C belongs to (C4 … B4 → 4) */
export function octaveOf(midi: Midi): number {
	return Math.floor(midi / 12) - 1;
}

export function isBlackKey(midi: Midi): boolean {
	return [1, 3, 6, 8, 10].includes(mod(midi, 12));
}

/** The frequency of a key in equal temperament (A4 = 440 Hz) */
export function frequency(midi: Midi): number {
	return 440 * 2 ** ((midi - 69) / 12);
}

/** The steps from C0 counted in letters: how high a note sits on the staff */
export function staffStep(x: Pick<Note, 'letter' | 'octave'>): number {
	return x.octave * 7 + x.letter;
}

export type SignStyle = 'unicode' | 'ascii';

/**
 * "E♭" (or "Eb" in the `ascii` style). (The style is a named string, not a boolean: as a `map`
 * callback, a boolean parameter would take the index and turn on for every item but the first.)
 */
export function spellingName(s: Spelling, style: SignStyle = 'unicode'): string {
	return LETTERS[s.letter] + (style === 'ascii' ? ASCII_SIGNS : SIGNS)[s.acc + 2];
}

/** "E♭4" */
export function noteName(x: Note, style: SignStyle = 'unicode'): string {
	return spellingName(x, style) + x.octave;
}

/** The same note with another spelling: `letter` must be within two half steps of it */
export function respell(x: Note, letter: Letter): Note | null {
	const midi = midiOf(x);
	// the candidate octaves: the letter may lie across a C from the note (B♯3 = C4)
	for (const octave of [x.octave - 1, x.octave, x.octave + 1]) {
		const acc = midi - midiOf(note(letter, 0, octave));
		if (isAccidental(acc)) return note(letter, acc, octave);
	}
	return null;
}

/** The plain spelling of a key: a white key's letter, a black key as a sharp or flat */
export function spellKey(midi: Midi, prefer: 'sharp' | 'flat' = 'sharp'): Note {
	const pc = mod(midi, 12);
	const octave = octaveOf(midi);
	const natural = LETTER_PC.indexOf(pc as (typeof LETTER_PC)[number]);
	if (natural >= 0) return note(natural as Letter, 0, octave);
	if (prefer === 'sharp') return note(LETTER_PC.indexOf((pc - 1) as (typeof LETTER_PC)[number]) as Letter, 1, octave);
	return note(LETTER_PC.indexOf((pc + 1) as (typeof LETTER_PC)[number]) as Letter, -1, octave);
}

/** Every spelling of a pitch class with at most `maxAcc` sharps or flats, naturals first */
export function spellingsOf(pc: number, maxAcc: 1 | 2 = 1): Spelling[] {
	const all: Spelling[] = [];
	for (const acc of [0, 1, -1, 2, -2] as const) {
		if (Math.abs(acc) > maxAcc) continue;
		for (let letter = 0; letter < 7; letter++) {
			if (mod(LETTER_PC[letter]! + acc, 12) === mod(pc, 12)) all.push({ letter: letter as Letter, acc });
		}
	}
	return all;
}

/** A key's plain name: "C♯/D♭" for a black key, the letter for a white one */
export function pianoKeyName(midi: Midi): string {
	if (!isBlackKey(midi)) return spellingName(spellKey(midi));
	return `${spellingName(spellKey(midi, 'sharp'))}/${spellingName(spellKey(midi, 'flat'))}`;
}

/** Reads "C#4", "Eb", "F♯3", "Bbb2" (without an octave: `options.octave`, else 4) */
export function parseNote(text: string, options: { readonly octave?: number } = {}): Note | null {
	const octave = options.octave ?? 4;
	const m = /^([A-G])(𝄫|𝄪|##|bb|x|#|b|♯|♭|♮)?(-?\d+)?$/.exec(text.trim());
	if (!m) return null;
	const letter = LETTERS.indexOf(m[1] as (typeof LETTERS)[number]) as Letter;
	const sign = m[2] ?? '';
	const acc: Accidental = ({ '': 0, '♮': 0, '#': 1, '♯': 1, b: -1, '♭': -1, '##': 2, x: 2, '𝄪': 2, bb: -2, '𝄫': -2 } as const)[sign as '#'];
	return note(letter, acc, m[3] === undefined ? octave : Number(m[3]));
}

/** Like `parseNote`, for notes written in code (throws on a typo) */
export function n(text: string): Note {
	const parsed = parseNote(text);
	if (!parsed) throw new Error(`Not a note: ${text}`);
	return parsed;
}

export function sameSpelling(a: Spelling, b: Spelling): boolean {
	return a.letter === b.letter && a.acc === b.acc;
}

/** The lowest and highest keys of an 88-key piano (A0, C8) */
export const PIANO_LOW: Midi = 21;
export const PIANO_HIGH: Midi = 108;
