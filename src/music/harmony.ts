/**
 * Harmony: the chords built on each degree of a key, their roman numerals and functions,
 * cadences, secondary dominants and chords borrowed from the parallel minor.
 *
 * Minor keys use natural minor for their chords, except the dominant (V, V7) and leading-note
 * chords (vii°, vii°7), which take the raised 7th of harmonic minor, as in common practice.
 */
import type { Chord, ChordType } from './chords';
import { above, iv } from './intervals';
import { type Note } from './notes';
import { scaleNotes } from './scales';
import { keyName, tonicNote, type Key } from './keys';

/** Degree 1–7 */
export type Degree = 1 | 2 | 3 | 4 | 5 | 6 | 7;

const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const;

const MAJOR_TRIADS: readonly ChordType[] = ['maj', 'min', 'min', 'maj', 'maj', 'min', 'dim'];
const MINOR_TRIADS: readonly ChordType[] = ['min', 'dim', 'maj', 'min', 'maj', 'maj', 'dim'];
const MAJOR_SEVENTHS: readonly ChordType[] = ['maj7', 'm7', 'm7', 'maj7', '7', 'm7', 'm7b5'];
const MINOR_SEVENTHS: readonly ChordType[] = ['m7', 'm7b5', 'maj7', 'm7', '7', 'maj7', 'dim7'];

/** The root of a degree's chord (in minor, the 7th is raised: the leading note) */
export function degreeRoot(key: Key, degree: Degree, octave = 4): Note {
	const type = key.mode === 'major' ? 'major' : degree === 7 ? 'harmonic-minor' : 'natural-minor';
	const notes = scaleNotes(tonicNote(key, octave), type);
	if (!notes) throw new Error(`${keyName(key)} needs triple accidentals`);
	return notes[degree - 1]!;
}

/** The chord on a degree of a key (triad, or seventh chord) */
export function diatonicChord(key: Key, degree: Degree, seventh = false, octave = 4): Chord {
	const types = key.mode === 'major' ? (seventh ? MAJOR_SEVENTHS : MAJOR_TRIADS) : seventh ? MINOR_SEVENTHS : MINOR_TRIADS;
	return { root: degreeRoot(key, degree, octave), type: types[degree - 1]! };
}

const SUFFIXES: Readonly<Record<ChordType, string>> = {
	maj: '', min: '', dim: '°', aug: '+', sus2: 'sus2', sus4: 'sus4', maj7: 'maj7', '7': '7', m7: '7', m7b5: 'ø7', dim7: '°7', add9: 'add9', '9': '9', maj9: 'maj9', m9: '9',
};

/** A roman numeral for a chord type on a degree: upper case major/augmented, lower case minor/diminished */
export function romanNumeral(degree: Degree, type: ChordType, prefix = ''): string {
	const lower = ['min', 'dim', 'm7', 'm7b5', 'dim7', 'm9'].includes(type);
	const base = NUMERALS[degree - 1]!;
	return prefix + (lower ? base.toLowerCase() : base) + SUFFIXES[type];
}

/** The numeral of a degree's diatonic chord in a key (V7 in minor, vii° …) */
export function diatonicNumeral(key: Key, degree: Degree, seventh = false): string {
	return romanNumeral(degree, diatonicChord(key, degree, seventh).type);
}

export type HarmonicFunction = 'tonic' | 'predominant' | 'dominant';

/**
 * The usual function of each degree's chord: I tonic; ii, IV and (most often) vi predominant;
 * V and vii° dominant. iii is weak and ambiguous: null. (vi also stands in for I after V, in the
 * deceptive cadence.)
 */
export function functionOf(degree: Degree): HarmonicFunction | null {
	return ({ 1: 'tonic', 2: 'predominant', 3: null, 4: 'predominant', 5: 'dominant', 6: 'predominant', 7: 'dominant' } as const)[degree];
}

export type Cadence = 'authentic' | 'plagal' | 'half' | 'deceptive';

export const CADENCE_NAMES: Readonly<Record<Cadence, string>> = {
	authentic: 'authentic (V–I)',
	plagal: 'plagal (IV–I)',
	half: 'half (ending on V)',
	deceptive: 'deceptive (V–vi)',
};

/** The cadence two chords (by degree) make at a phrase end, if any (vii°–I counts as authentic, as a weaker form) */
export function cadenceOf(from: Degree, to: Degree): Cadence | null {
	if ((from === 5 || from === 7) && to === 1) return 'authentic';
	if (from === 4 && to === 1) return 'plagal';
	if (from === 5 && to === 6) return 'deceptive';
	if (to === 5 && from !== 5) return 'half';
	return null;
}

/**
 * The degrees whose chords can have a secondary dominant: major or minor chords other than the
 * tonic (in minor, VII is the subtonic chord on the natural 7th: V/VII)
 */
export function tonicizable(key: Key): Degree[] {
	return key.mode === 'major' ? [2, 3, 4, 5, 6] : [3, 4, 5, 6, 7];
}

function targetRoot(key: Key, target: Degree, octave: number): Note {
	if (!tonicizable(key).includes(target)) throw new Error(`Degree ${target} of ${keyName(key)} can't be tonicized`);
	if (key.mode === 'minor' && target === 7) return scaleNotes(tonicNote(key, octave), 'natural-minor')![6]!;
	return degreeRoot(key, target, octave);
}

/** The dominant (major triad or dominant 7th) a perfect 5th above a chord's root: V/x */
export function secondaryDominant(key: Key, target: Degree, seventh = false, octave = 4): Chord {
	return { root: above(targetRoot(key, target, octave), iv('P5'))!, type: seventh ? '7' : 'maj' };
}

/** "V/V", "V7/ii", "V/VII" */
export function secondaryNumeral(key: Key, target: Degree, seventh = false): string {
	const numeral = key.mode === 'minor' && target === 7 ? 'VII' : diatonicNumeral(key, target);
	return `V${seventh ? '7' : ''}/${numeral}`;
}

/** Chords a major key commonly borrows from its parallel minor */
export const BORROWED = [
	{ numeral: 'iv', interval: 'P4', type: 'min' },
	{ numeral: '♭VI', interval: 'm6', type: 'maj' },
	{ numeral: '♭VII', interval: 'm7', type: 'maj' },
	{ numeral: '♭III', interval: 'm3', type: 'maj' },
] as const satisfies readonly { numeral: string; interval: string; type: ChordType }[];

export type Borrowed = (typeof BORROWED)[number];

/** A borrowed chord in a major key */
export function borrowedChord(key: Key, borrowed: Borrowed, octave = 4): Chord {
	if (key.mode !== 'major') throw new Error('Borrowed chords here are for major keys');
	return { root: above(tonicNote(key, octave), iv(borrowed.interval))!, type: borrowed.type };
}

/** The Neapolitan chord: a major triad on the lowered 2nd degree (D♭ in C), usually in first inversion */
export function neapolitan(key: Key, octave = 4): Chord {
	return { root: above(tonicNote(key, octave), iv('m2'))!, type: 'maj' };
}

/**
 * The Italian augmented sixth chord: ♭6 in the bass, the tonic, and ♯4 (A♭ C F♯ in C), whose
 * augmented 6th expands outward to the dominant's octave. (French adds 2, German adds ♭3.)
 */
export function italianSixth(key: Key, octave = 3): Note[] {
	const tonic = tonicNote(key, octave);
	return [above(tonic, iv('m6'))!, above(tonic, iv('P8'))!, above(tonic, iv('A11'))!];
}
