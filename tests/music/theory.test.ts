import { describe, expect, it } from 'vitest';
import { above, below, between, intervalName, invert, iv, semitones } from '../../src/music/intervals';
import { midiOf, n, noteName, parseNote, pianoKeyName, respell, spellKey, spellingName } from '../../src/music/notes';
import { MODES, scaleNotes } from '../../src/music/scales';
import { allKeys, keyName, keyWithSignature, parallelKey, relativeKey, signatureLetters, signatureNotes, signatureOf } from '../../src/music/keys';
import { chordNotes, chordSymbol, hasSeventh, invertedNotes, playsChord, slashSymbol } from '../../src/music/chords';
import { cadenceOf, diatonicChord, diatonicNumeral, italianSixth, neapolitan, romanNumeral, secondaryDominant, secondaryNumeral, type Degree } from '../../src/music/harmony';
import { beatUnit, beatsOf, beatsPerBar, beatsText, meterName } from '../../src/music/rhythm';

const names = (notes: { letter: number; acc: number; octave: number }[] | null) => notes?.map((x) => noteName(x as never)).join(' ');
const pcNames = (notes: { letter: number; acc: number }[] | null) => notes?.map((x) => spellingName(x as never)).join(' ');
const key = (text: string) => {
	const [tonic, mode] = text.split(' ');
	const t = n(tonic!);
	return { tonic: { letter: t.letter, acc: t.acc }, mode: mode as 'major' | 'minor' };
};

describe('notes', () => {
	it('maps names to piano keys (scientific pitch: middle C = C4 = 60)', () => {
		expect(midiOf(n('C4'))).toBe(60);
		expect(midiOf(n('A4'))).toBe(69);
		expect(midiOf(n('A0'))).toBe(21);
		expect(midiOf(n('C8'))).toBe(108);
		expect(midiOf(n('B#3'))).toBe(60);
		expect(midiOf(n('Cb4'))).toBe(59);
		expect(midiOf(n('F##4'))).toBe(67);
		expect(midiOf(n('Ebb4'))).toBe(62);
	});
	it('spells keys and respells notes', () => {
		expect(noteName(spellKey(61))).toBe('C♯4');
		expect(noteName(spellKey(61, 'flat'))).toBe('D♭4');
		expect(noteName(spellKey(71))).toBe('B4');
		expect(pianoKeyName(70)).toBe('A♯/B♭');
		expect(noteName(respell(n('C4'), 6)!)).toBe('B♯3');
		expect(noteName(respell(n('B3'), 0)!)).toBe('C♭4');
		expect(respell(n('C4'), 4)).toBeNull();
	});
	it('parses what it writes', () => {
		for (const text of ['C𝄫2', 'D♭3', 'E4', 'F♯5', 'G𝄪6']) expect(noteName(parseNote(text)!)).toBe(text);
		expect(parseNote('H4')).toBeNull();
		expect(noteName(parseNote('E', { octave: 2 })!)).toBe('E2');
	});
});

describe('intervals', () => {
	it('knows the sizes', () => {
		const sizes = { P1: 0, m2: 1, M2: 2, m3: 3, M3: 4, P4: 5, A4: 6, d5: 6, P5: 7, m6: 8, M6: 9, m7: 10, M7: 11, P8: 12, M9: 14, M10: 16, P11: 17, P12: 19, d7: 9, A2: 3 };
		for (const [s, size] of Object.entries(sizes)) expect(semitones(iv(s)), s).toBe(size);
	});
	it('spells intervals above and below by letter', () => {
		expect(noteName(above(n('C4'), iv('A2'))!)).toBe('D♯4');
		expect(noteName(above(n('C4'), iv('m3'))!)).toBe('E♭4');
		expect(noteName(above(n('B3'), iv('M3'))!)).toBe('D♯4');
		expect(noteName(above(n('E4'), iv('P5'))!)).toBe('B4');
		expect(noteName(above(n('F4'), iv('A4'))!)).toBe('B4');
		expect(noteName(above(n('B4'), iv('d5'))!)).toBe('F5');
		expect(noteName(below(n('C4'), iv('m3'))!)).toBe('A3');
		expect(noteName(below(n('E♭4'), iv('M6'))!)).toBe('G♭3');
		expect(noteName(above(n('C4'), iv('M10'))!)).toBe('E5');
	});
	it('names the interval between two notes', () => {
		expect(intervalName(between(n('C4'), n('E4'))!)).toBe('major 3rd');
		expect(intervalName(between(n('C4'), n('D#4'))!)).toBe('augmented 2nd');
		expect(intervalName(between(n('E4'), n('C4'))!)).toBe('major 3rd');
		expect(intervalName(between(n('C4'), n('C5'))!)).toBe('perfect octave');
		expect(intervalName(between(n('C4'), n('C4'))!)).toBe('perfect unison');
		expect(intervalName(between(n('C4'), n('E5'))!)).toBe('major 10th');
		expect(intervalName(between(n('B3'), n('F4'))!)).toBe('diminished 5th');
	});
	it('inverts: numbers add to 9, qualities swap', () => {
		expect(invert(iv('M3'))).toEqual(iv('m6'));
		expect(invert(iv('P4'))).toEqual(iv('P5'));
		expect(invert(iv('A4'))).toEqual(iv('d5'));
		expect(invert(iv('m2'))).toEqual(iv('M7'));
		expect(invert(iv('M10'))).toEqual(iv('m6'));
		expect(invert(iv('A8'))).toBeNull();
	});
	it('agrees with itself: between(x, above(x, i)) = i for every note and interval', () => {
		for (const s of ['P1', 'm2', 'M2', 'A2', 'm3', 'M3', 'P4', 'A4', 'd5', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8', 'M9']) {
			for (const from of ['C4', 'F#3', 'Bb2', 'E4', 'Ab5', 'G#4']) {
				const to = above(n(from), iv(s));
				if (to) expect(between(n(from), to), `${s} above ${from}`).toEqual(iv(s));
			}
		}
	});
});

describe('scales', () => {
	it('spells major scales with one of each letter', () => {
		expect(names(scaleNotes(n('C4'), 'major'))).toBe('C4 D4 E4 F4 G4 A4 B4 C5');
		expect(pcNames(scaleNotes(n('F#4'), 'major'))).toBe('F♯ G♯ A♯ B C♯ D♯ E♯ F♯');
		expect(pcNames(scaleNotes(n('Gb4'), 'major'))).toBe('G♭ A♭ B♭ C♭ D♭ E♭ F G♭');
		expect(pcNames(scaleNotes(n('Cb4'), 'major'))).toBe('C♭ D♭ E♭ F♭ G♭ A♭ B♭ C♭');
	});
	it('spells minor scales', () => {
		expect(pcNames(scaleNotes(n('A4'), 'natural-minor'))).toBe('A B C D E F G A');
		expect(pcNames(scaleNotes(n('A4'), 'harmonic-minor'))).toBe('A B C D E F G♯ A');
		expect(pcNames(scaleNotes(n('A4'), 'melodic-minor'))).toBe('A B C D E F♯ G♯ A');
		expect(pcNames(scaleNotes(n('G#4'), 'harmonic-minor'))).toBe('G♯ A♯ B C♯ D♯ E F𝄪 G♯');
	});
	it('gives the white-key modes from each letter', () => {
		const tonics = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4'];
		MODES.forEach((mode, i) => expect(scaleNotes(n(tonics[i]!), mode)!.every((x) => x.acc === 0), mode).toBe(true));
		expect(pcNames(scaleNotes(n('D4'), 'lydian'))).toBe('D E F♯ G♯ A B C♯ D');
	});
	it('spells pentatonic, blues and symmetric scales', () => {
		expect(pcNames(scaleNotes(n('C4'), 'major-pentatonic'))).toBe('C D E G A C');
		expect(pcNames(scaleNotes(n('A4'), 'minor-pentatonic'))).toBe('A C D E G A');
		expect(pcNames(scaleNotes(n('C4'), 'blues'))).toBe('C E♭ F G♭ G B♭ C');
		expect(pcNames(scaleNotes(n('Gb4'), 'major-pentatonic'))).toBe('G♭ A♭ B♭ D♭ E♭ G♭');
		expect(scaleNotes(n('C4'), 'chromatic')!.map(midiOf)).toEqual(Array.from({ length: 13 }, (_, i) => 60 + i));
	});
});

describe('keys', () => {
	it('knows every signature', () => {
		const majors = allKeys('major').map(keyName).join(', ');
		expect(majors).toBe('C♭ major, G♭ major, D♭ major, A♭ major, E♭ major, B♭ major, F major, C major, G major, D major, A major, E major, B major, F♯ major, C♯ major');
		const minors = allKeys('minor').map(keyName).join(', ');
		expect(minors).toBe('A♭ minor, E♭ minor, B♭ minor, F minor, C minor, G minor, D minor, A minor, E minor, B minor, F♯ minor, C♯ minor, G♯ minor, D♯ minor, A♯ minor');
	});
	it('matches each key signature to its scale', () => {
		for (const mode of ['major', 'minor'] as const) {
			for (const k of allKeys(mode)) {
				const scale = scaleNotes({ ...k.tonic, octave: 4 }, mode === 'major' ? 'major' : 'natural-minor')!;
				const altered = scale.slice(0, 7).filter((x) => x.acc !== 0);
				expect(altered.length, keyName(k)).toBe(Math.abs(signatureOf(k)));
				const letters = new Set(signatureLetters(signatureOf(k)).map((s) => spellingName(s)));
				for (const x of altered) expect(letters.has(spellingName(x)), keyName(k)).toBe(true);
			}
		}
	});
	it('relative and parallel keys', () => {
		expect(keyName(relativeKey(key('C major')))).toBe('A minor');
		expect(keyName(relativeKey(key('C# minor')))).toBe('E major');
		expect(keyName(parallelKey(key('G major')))).toBe('G minor');
		expect(keyName(keyWithSignature(-3, 'minor'))).toBe('C minor');
	});
	it('places signatures on the staff', () => {
		expect(names(signatureNotes(4, 'treble'))).toBe('F♯5 C♯5 G♯5 D♯5');
		expect(names(signatureNotes(-3, 'bass'))).toBe('B♭2 E♭3 A♭2');
	});
});

describe('chords', () => {
	it('spells chords by their intervals', () => {
		expect(pcNames(chordNotes({ root: n('C4'), type: 'maj' }))).toBe('C E G');
		expect(pcNames(chordNotes({ root: n('C4'), type: 'dim7' }))).toBe('C E♭ G♭ B𝄫');
		expect(pcNames(chordNotes({ root: n('C4'), type: 'm7b5' }))).toBe('C E♭ G♭ B♭');
		expect(pcNames(chordNotes({ root: n('F#4'), type: 'aug' }))).toBe('F♯ A♯ C𝄪');
		expect(pcNames(chordNotes({ root: n('C4'), type: '9' }))).toBe('C E G B♭ D');
		expect(chordSymbol(n('Eb'), 'm7')).toBe('E♭m7');
	});
	it('inverts chords', () => {
		const c = { root: n('C4'), type: 'maj' as const };
		expect(names(invertedNotes(c, 1))).toBe('E4 G4 C5');
		expect(names(invertedNotes(c, 2))).toBe('G4 C5 E5');
		expect(slashSymbol(c, 1)).toBe('C/E');
		// a 9th chord's root moves above the new bass too
		const add9 = invertedNotes({ root: n('C4'), type: 'add9' }, 3)!.map(midiOf);
		expect(add9[0]).toBe(74);
		expect(Math.min(...add9)).toBe(74);
		expect(hasSeventh('add9')).toBe(false);
		expect(hasSeventh('9')).toBe(true);
	});
	it('checks played chords by pitch class and bass', () => {
		expect(playsChord([64, 67, 72], [0, 4, 7], null)).toBe(true);
		expect(playsChord([64, 67, 72], [0, 4, 7], 0)).toBe(false);
		expect(playsChord([60, 64, 67, 72], [0, 4, 7], 0)).toBe(true);
		expect(playsChord([60, 64], [0, 4, 7], null)).toBe(false);
		expect(playsChord([60, 63, 67], [0, 4, 7], null)).toBe(false);
	});
});

describe('harmony', () => {
	const numerals = (k: string, seventh = false) => ([1, 2, 3, 4, 5, 6, 7] as Degree[]).map((d) => diatonicNumeral(key(k), d, seventh)).join(' ');
	it('builds the chords of major and minor keys', () => {
		expect(numerals('C major')).toBe('I ii iii IV V vi vii°');
		expect(numerals('A minor')).toBe('i ii° III iv V VI vii°');
		expect(numerals('C major', true)).toBe('Imaj7 ii7 iii7 IVmaj7 V7 vi7 viiø7');
		expect(numerals('A minor', true)).toBe('i7 iiø7 IIImaj7 iv7 V7 VImaj7 vii°7');
		expect(chordSymbol(diatonicChord(key('A minor'), 7).root, diatonicChord(key('A minor'), 7).type)).toBe('G♯°');
		expect(chordSymbol(diatonicChord(key('Eb major'), 5, true).root, '7')).toBe('B♭7');
	});
	it('secondary dominants, Neapolitan, augmented sixth', () => {
		const v = secondaryDominant(key('C major'), 5, true);
		expect(chordSymbol(v.root, v.type)).toBe('D7');
		const vii = secondaryDominant(key('C major'), 2);
		expect(chordSymbol(vii.root, vii.type)).toBe('A');
		expect(chordSymbol(neapolitan(key('C major')).root, 'maj')).toBe('D♭');
		expect(names(italianSixth(key('C major')))).toBe('A♭3 C4 F♯4');
		expect(secondaryNumeral(key('A minor'), 7)).toBe('V/VII');
		expect(chordSymbol(secondaryDominant(key('A minor'), 7).root, 'maj')).toBe('D');
		expect(() => secondaryDominant(key('C major'), 7)).toThrow();
		expect(romanNumeral(5, 'sus4')).toBe('Vsus4');
		expect(romanNumeral(2, 'm9')).toBe('ii9');
	});
	it('names cadences', () => {
		expect(cadenceOf(5, 1)).toBe('authentic');
		expect(cadenceOf(4, 1)).toBe('plagal');
		expect(cadenceOf(5, 6)).toBe('deceptive');
		expect(cadenceOf(2, 5)).toBe('half');
	});
});

describe('rhythm', () => {
	it('counts beats', () => {
		const quarter = { value: 'quarter' } as const;
		expect(beatsOf({ value: 'half', dotted: true }, quarter)).toBe(3);
		expect(beatsOf({ value: 'eighth' }, quarter)).toBe(0.5);
		expect(beatsText(beatsOf({ value: 'eighth' }, beatUnit({ top: 6, bottom: 8 })))).toBe('⅓');
		expect(beatsText(beatsOf({ value: 'quarter', dotted: true }, quarter))).toBe('1½');
		expect(beatsPerBar({ top: 6, bottom: 8 })).toBe(2);
		expect(beatUnit({ top: 6, bottom: 8 })).toEqual({ value: 'quarter', dotted: true });
		expect(meterName({ top: 3, bottom: 4 })).toBe('simple triple');
		expect(meterName({ top: 12, bottom: 8 })).toBe('compound quadruple');
		expect(meterName({ top: 2, bottom: 2 })).toBe('simple duple');
	});
});
