/**
 * Chords: notes stacked in 3rds above a root (triads, seventh chords), plus suspended and added-tone
 * chords. A chord is spelled from its root by its intervals (C°7 = C E♭ G♭ B𝄫), and can be played
 * in inversion: the 3rd, 5th or 7th in the bass.
 */
import { above, ivList, type Interval } from './intervals';
import { midiOf, mod, pitchClass, spellingName, type Midi, type Note, type Spelling } from './notes';

export type ChordType = 'maj' | 'min' | 'dim' | 'aug' | 'sus2' | 'sus4' | 'maj7' | '7' | 'm7' | 'm7b5' | 'dim7' | 'add9' | '9' | 'maj9' | 'm9';

interface ChordInfo {
	readonly name: string;
	/** After the root's name: C, Cm, C°, C+, Cmaj7 … */
	readonly symbol: string;
	/** Above the root, lowest first; the root's P1 included */
	readonly intervals: readonly Interval[];
}

export const CHORDS: Readonly<Record<ChordType, ChordInfo>> = {
	maj: { name: 'major', symbol: '', intervals: ivList('P1 M3 P5') },
	min: { name: 'minor', symbol: 'm', intervals: ivList('P1 m3 P5') },
	dim: { name: 'diminished', symbol: '°', intervals: ivList('P1 m3 d5') },
	aug: { name: 'augmented', symbol: '+', intervals: ivList('P1 M3 A5') },
	sus2: { name: 'suspended 2nd', symbol: 'sus2', intervals: ivList('P1 M2 P5') },
	sus4: { name: 'suspended 4th', symbol: 'sus4', intervals: ivList('P1 P4 P5') },
	maj7: { name: 'major 7th', symbol: 'maj7', intervals: ivList('P1 M3 P5 M7') },
	'7': { name: 'dominant 7th', symbol: '7', intervals: ivList('P1 M3 P5 m7') },
	m7: { name: 'minor 7th', symbol: 'm7', intervals: ivList('P1 m3 P5 m7') },
	m7b5: { name: 'half-diminished 7th', symbol: 'ø7', intervals: ivList('P1 m3 d5 m7') },
	dim7: { name: 'diminished 7th', symbol: '°7', intervals: ivList('P1 m3 d5 d7') },
	add9: { name: 'added 9th', symbol: 'add9', intervals: ivList('P1 M3 P5 M9') },
	'9': { name: 'dominant 9th', symbol: '9', intervals: ivList('P1 M3 P5 m7 M9') },
	maj9: { name: 'major 9th', symbol: 'maj9', intervals: ivList('P1 M3 P5 M7 M9') },
	m9: { name: 'minor 9th', symbol: 'm9', intervals: ivList('P1 m3 P5 m7 M9') },
};

export const TRIADS = ['maj', 'min', 'dim', 'aug'] as const satisfies readonly ChordType[];
export const SEVENTHS = ['maj7', '7', 'm7', 'm7b5', 'dim7'] as const satisfies readonly ChordType[];

/** A chord: its root (with an octave, for playing it) and type */
export interface Chord {
	readonly root: Note;
	readonly type: ChordType;
}

/** The chord's notes in root position, root first (null if one needs a triple accidental) */
export function chordNotes(chord: Chord): Note[] | null {
	const notes = CHORDS[chord.type].intervals.map((i) => above(chord.root, i));
	return notes.every((x) => x !== null) ? notes : null;
}

/**
 * The notes in an inversion (0 root position, 1 first: the 3rd in the bass, 2 second, 3 third):
 * the notes below the new bass go up an octave
 */
export function invertedNotes(chord: Chord, inversion: number): Note[] | null {
	const notes = chordNotes(chord);
	if (!notes || !Number.isInteger(inversion) || inversion < 0 || inversion >= notes.length) return null;
	const bass = notes[inversion]!;
	// every other note goes up by octaves until it's above the bass (a 9th's root moves too)
	const placed = notes.map((x, i) => {
		if (i === inversion) return x;
		let y = x;
		while (midiOf(y) <= midiOf(bass)) y = { ...y, octave: y.octave + 1 };
		return y;
	});
	return [bass, ...placed.filter((_, i) => i !== inversion).sort((a, b) => midiOf(a) - midiOf(b))];
}

export function chordKeys(chord: Chord, inversion = 0): Midi[] | null {
	return invertedNotes(chord, inversion)?.map(midiOf) ?? null;
}

/** The pitch classes a chord holds, root first */
export function chordPitchClasses(chord: Chord): number[] | null {
	return chordNotes(chord)?.map(pitchClass) ?? null;
}

/** "E♭m7", "B°", "F♯+" */
export function chordSymbol(root: Spelling, type: ChordType): string {
	return spellingName(root) + CHORDS[type].symbol;
}

/** "E♭ minor 7th" */
export function chordName(root: Spelling, type: ChordType): string {
	return `${spellingName(root)} ${CHORDS[type].name}`;
}

export const INVERSION_NAMES = ['root position', 'first inversion', 'second inversion', 'third inversion'] as const;

/** "C/E": a chord symbol with its bass note, when that isn't the root */
export function slashSymbol(chord: Chord, inversion: number): string {
	const bass = chordNotes(chord)?.[inversion];
	if (!bass) throw new Error(`No inversion ${inversion} of ${chordSymbol(chord.root, chord.type)}`);
	const base = chordSymbol(chord.root, chord.type);
	return inversion === 0 ? base : `${base}/${spellingName(bass)}`;
}

/** Whether a chord type has a 7th (seventh and ninth chords; not add9) */
export function hasSeventh(type: ChordType): boolean {
	return CHORDS[type].intervals.some((i) => i.number === 7);
}

/** Whether a set of keys plays exactly a chord's pitch classes (doublings allowed), with the given bass */
export function playsChord(keys: readonly Midi[], pcs: readonly number[], bass: number | null): boolean {
	if (!keys.length) return false;
	const played = new Set(keys.map((k) => mod(k, 12)));
	const wanted = new Set(pcs.map((p) => mod(p, 12)));
	if (played.size !== wanted.size || [...played].some((p) => !wanted.has(p))) return false;
	return bass === null || mod(Math.min(...keys), 12) === mod(bass, 12);
}
