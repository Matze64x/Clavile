/**
 * Keys and key signatures. A key's place on the circle of fifths is its number of sharps
 * (positive) or flats (negative): C major 0, G major 1, F major -1, … C♯ major 7, C♭ major -7.
 * A minor key has the signature of its relative major, three half steps (a minor 3rd) up.
 */
import { mod, note, sameSpelling, spellingName, type Accidental, type Letter, type Note, type Spelling } from './notes';

export type KeyMode = 'major' | 'minor';

export interface Key {
	readonly tonic: Spelling;
	readonly mode: KeyMode;
}

/** The order sharps are added in (F C G D A E B): also the naturals along the line of fifths, F = -1 … B = 5 */
export const SHARP_ORDER: readonly Letter[] = [3, 0, 4, 1, 5, 2, 6];
/** The order flats are added in: the reverse */
export const FLAT_ORDER: readonly Letter[] = [...SHARP_ORDER].reverse();

/** A spelling's place on the line of fifths: C 0, G 1 … B 5, F -1; C♯ 7, B♭ -2 */
export function fifthsOfSpelling(s: Spelling): number {
	return SHARP_ORDER.indexOf(s.letter) - 1 + 7 * s.acc;
}

/** The key signature: sharps (> 0) or flats (< 0) */
export function signatureOf(key: Key): number {
	return fifthsOfSpelling(key.tonic) - (key.mode === 'minor' ? 3 : 0);
}

/** The spelling at a place on the line of fifths (-15 … 19: F𝄫 … B𝄪) */
export function spellingAtFifths(fifths: number): Spelling {
	// F C G D A E B are -1 … 5 for naturals; every 7 further is one more sharp or flat
	const acc = Math.floor((fifths + 1) / 7);
	if (!Number.isInteger(fifths) || Math.abs(acc) > 2) throw new Error(`No spelling ${fifths} fifths from C`);
	return { letter: SHARP_ORDER[mod(fifths + 1, 7)]!, acc: acc as Accidental };
}

/** The key with a signature (-7 … 7) */
export function keyWithSignature(signature: number, mode: KeyMode): Key {
	if (!Number.isInteger(signature) || Math.abs(signature) > 7) throw new Error(`No key signature with ${signature} sharps`);
	return { tonic: spellingAtFifths(signature + (mode === 'minor' ? 3 : 0)), mode };
}

/** Is it one of the 15 major or 15 minor keys written with a key signature? */
export function isStandardKey(key: Key): boolean {
	return Math.abs(signatureOf(key)) <= 7;
}

/** All 15 keys of a mode, from 7 flats to 7 sharps */
export function allKeys(mode: KeyMode): Key[] {
	return Array.from({ length: 15 }, (_, i) => keyWithSignature(i - 7, mode));
}

/** The altered letters of a signature, in the order they're written */
export function signatureLetters(signature: number): Spelling[] {
	if (signature >= 0) return SHARP_ORDER.slice(0, signature).map((letter) => ({ letter, acc: 1 }));
	return FLAT_ORDER.slice(0, -signature).map((letter) => ({ letter, acc: -1 }));
}

/** Where a signature's sharps and flats sit on each clef (the usual positions) */
export function signatureNotes(signature: number, clef: 'treble' | 'bass'): Note[] {
	// treble: sharps F5 C5 G5 D5 A4 E5 B4, flats B4 E5 A4 D5 G4 C5 F4; bass two octaves lower
	const sharps: readonly [Letter, number][] = [[3, 5], [0, 5], [4, 5], [1, 5], [5, 4], [2, 5], [6, 4]];
	const flats: readonly [Letter, number][] = [[6, 4], [2, 5], [5, 4], [1, 5], [4, 4], [0, 5], [3, 4]];
	const shift = clef === 'bass' ? -2 : 0;
	const list = signature >= 0 ? sharps.slice(0, signature) : flats.slice(0, -signature);
	return list.map(([letter, octave]) => note(letter, signature >= 0 ? 1 : -1, octave + shift));
}

/** The relative key: same signature, the other mode */
export function relativeKey(key: Key): Key {
	return keyWithSignature(signatureOf(key), key.mode === 'major' ? 'minor' : 'major');
}

/** The parallel key: same tonic, the other mode */
export function parallelKey(key: Key): Key {
	return { tonic: key.tonic, mode: key.mode === 'major' ? 'minor' : 'major' };
}

/** The key a 5th up (one more sharp): its dominant key (throws past 7 sharps) */
export function dominantKey(key: Key): Key {
	return keyWithSignature(signatureOf(key) + 1, key.mode);
}

/** The key a 5th down (one more flat): its subdominant key */
export function subdominantKey(key: Key): Key {
	return keyWithSignature(signatureOf(key) - 1, key.mode);
}

/** "E♭ major", "C♯ minor" */
export function keyName(key: Key): string {
	return `${spellingName(key.tonic)} ${key.mode}`;
}

/** "3 sharps", "1 flat", "no sharps or flats" */
export function signatureText(signature: number): string {
	if (signature === 0) return 'no sharps or flats';
	const count = Math.abs(signature);
	return `${count} ${signature > 0 ? 'sharp' : 'flat'}${count === 1 ? '' : 's'}`;
}

/** The tonic as a note in an octave */
export function tonicNote(key: Key, octave: number): Note {
	return note(key.tonic.letter, key.tonic.acc, octave);
}

export function sameKey(a: Key, b: Key): boolean {
	return a.mode === b.mode && sameSpelling(a.tonic, b.tonic);
}
