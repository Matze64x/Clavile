/**
 * Scales as intervals above their tonic, spelled from any tonic: a seven-note scale uses each
 * letter once, so its spelling follows from the intervals (F♯ major has E♯, not F).
 */
import { above, iv, ivList, type Interval } from './intervals';
import { midiOf, type Midi, type Note } from './notes';

export type ScaleType =
	| 'major'
	| 'natural-minor'
	| 'harmonic-minor'
	| 'melodic-minor'
	| 'ionian'
	| 'dorian'
	| 'phrygian'
	| 'lydian'
	| 'mixolydian'
	| 'aeolian'
	| 'locrian'
	| 'major-pentatonic'
	| 'minor-pentatonic'
	| 'blues'
	| 'whole-tone'
	| 'octatonic'
	| 'chromatic';

interface ScaleInfo {
	readonly name: string;
	/** Above the tonic, ascending, without the octave */
	readonly intervals: readonly Interval[];
}

export const SCALES: Readonly<Record<ScaleType, ScaleInfo>> = {
	major: { name: 'major', intervals: ivList('P1 M2 M3 P4 P5 M6 M7') },
	'natural-minor': { name: 'natural minor', intervals: ivList('P1 M2 m3 P4 P5 m6 m7') },
	'harmonic-minor': { name: 'harmonic minor', intervals: ivList('P1 M2 m3 P4 P5 m6 M7') },
	// (going up; classically it comes down as natural minor)
	'melodic-minor': { name: 'melodic minor', intervals: ivList('P1 M2 m3 P4 P5 M6 M7') },
	// (the same notes as major: another name for the 1st mode)
	ionian: { name: 'Ionian', intervals: ivList('P1 M2 M3 P4 P5 M6 M7') },
	dorian: { name: 'Dorian', intervals: ivList('P1 M2 m3 P4 P5 M6 m7') },
	phrygian: { name: 'Phrygian', intervals: ivList('P1 m2 m3 P4 P5 m6 m7') },
	lydian: { name: 'Lydian', intervals: ivList('P1 M2 M3 A4 P5 M6 M7') },
	mixolydian: { name: 'Mixolydian', intervals: ivList('P1 M2 M3 P4 P5 M6 m7') },
	// (the same notes as natural minor)
	aeolian: { name: 'Aeolian', intervals: ivList('P1 M2 m3 P4 P5 m6 m7') },
	locrian: { name: 'Locrian', intervals: ivList('P1 m2 m3 P4 d5 m6 m7') },
	'major-pentatonic': { name: 'major pentatonic', intervals: ivList('P1 M2 M3 P5 M6') },
	'minor-pentatonic': { name: 'minor pentatonic', intervals: ivList('P1 m3 P4 P5 m7') },
	blues: { name: 'blues', intervals: ivList('P1 m3 P4 d5 P5 m7') },
	'whole-tone': { name: 'whole-tone', intervals: ivList('P1 M2 M3 A4 A5 A6') },
	// (whole step first; the half-step-first form is a mode of it)
	octatonic: { name: 'diminished (whole–half)', intervals: ivList('P1 M2 m3 P4 d5 m6 M6 M7') },
	// (spelled with sharps going up)
	chromatic: { name: 'chromatic', intervals: ivList('P1 A1 M2 A2 M3 P4 A4 P5 A5 M6 A6 M7') },
};

/** The seven modes of the major scale, from its 1st to its 7th degree */
export const MODES = ['ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian'] as const satisfies readonly ScaleType[];
export type Mode = (typeof MODES)[number];

/** A scale's notes from the tonic up to its octave (null if a note would need a triple accidental) */
export function scaleNotes(tonic: Note, type: ScaleType): Note[] | null {
	const notes = [...SCALES[type].intervals, iv('P8')].map((i) => above(tonic, i));
	return notes.every((x) => x !== null) ? notes : null;
}

/** Melodic minor coming down (natural minor), from the octave to the tonic */
export function melodicMinorDown(tonic: Note): Note[] | null {
	const up = scaleNotes(tonic, 'natural-minor');
	return up && up.reverse();
}

/** The keys a scale is played on, going up from the tonic to its octave */
export function scaleKeys(tonic: Note, type: ScaleType): Midi[] | null {
	return scaleNotes(tonic, type)?.map(midiOf) ?? null;
}

export function scaleName(type: ScaleType): string {
	return SCALES[type].name;
}

/**
 * The names of the degrees of a major or minor scale, 1–7. (A 7th a whole step below the tonic, as
 * in natural minor, is the *subtonic* instead of the leading note.)
 */
export const DEGREE_NAMES = ['tonic', 'supertonic', 'mediant', 'subdominant', 'dominant', 'submediant', 'leading note'] as const;
