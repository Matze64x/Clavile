/** Topic 9: modes and more scales — the seven modes, their colors, pentatonic, blues, symmetric scales. */
import { below, iv } from '../../music/intervals';
import { midiOf, n, noteName, spellingName, type Note } from '../../music/notes';
import { MODES, SCALES, scaleNotes, type Mode, type ScaleType } from '../../music/scales';
import { choose, distractors, playKeys, retry, rounds, spelled } from '../ask';
import { melody, ROUND_LENGTH, type Question } from '../quiz';
import type { Random } from '../random';
import type { TopicDef } from '../topic';

const WHITE_TONIC: Record<Mode, string> = { ionian: 'C4', dorian: 'D4', phrygian: 'E4', lydian: 'F4', mixolydian: 'G4', aeolian: 'A4', locrian: 'B3' };

/** What makes each mode sound like itself */
const COLOR: Record<Mode, string> = {
	ionian: 'the major scale itself',
	dorian: 'natural minor with a raised (major) 6th',
	phrygian: 'natural minor with a lowered 2nd',
	lydian: 'major with a raised 4th',
	mixolydian: 'major with a lowered 7th',
	aeolian: 'natural minor itself',
	locrian: 'natural minor with a lowered 2nd and 5th',
};

/** The interval from a mode's tonic down to its parent major's tonic */
const TO_PARENT: Record<Mode, string> = { ionian: 'P1', dorian: 'M2', phrygian: 'M3', lydian: 'P4', mixolydian: 'P5', aeolian: 'M6', locrian: 'M7' };

/** The same, in symbols, for drill prompts */
const SHORT_COLOR: Record<Mode, string> = {
	ionian: 'major',
	dorian: 'minor with ♯6',
	phrygian: 'minor with ♭2',
	lydian: 'major with ♯4',
	mixolydian: 'major with ♭7',
	aeolian: 'natural minor',
	locrian: 'minor with ♭2 ♭5',
};

const modeName = (m: Mode) => SCALES[m].name;

function playScale(tonic: Note, type: ScaleType, why: string): Question | null {
	const notes = scaleNotes(tonic, type);
	if (!notes || notes.some((x) => Math.abs(x.acc) > 1)) return null;
	return playKeys(`${spellingName(tonic)} ${SCALES[type].name} ↑`, notes, {
		anyOctave: true,
		explain: `${spellingName(tonic)} ${SCALES[type].name}: ${spelled(notes)}: ${why}.`,
	});
}

function playMode(tonic: Note, mode: Mode): Question | null {
	return playScale(tonic, mode, COLOR[mode]);
}

function whiteModeQuestion(mode: Mode, random: Random): Question {
	const tonic = n(WHITE_TONIC[mode]);
	const notes = scaleNotes(tonic, mode)!;
	const right = modeName(mode);
	return choose(`White keys ${spellingName(tonic)} to ${spellingName(tonic)}: which mode?`, right, distractors(random, right, MODES.map(modeName), 3), {
		marks: notes.map(midiOf),
		sound: melody(notes.map(midiOf)),
		explain: `White keys from ${spellingName(tonic)}: ${right} (${COLOR[mode]}).`,
	}, random);
}

function parentQuestion(tonic: Note, mode: Mode, random: Random): Question | null {
	const parent = below(tonic, iv(TO_PARENT[mode]));
	if (!parent || Math.abs(parent.acc) > 1 || Math.abs(tonic.acc) > 1) return null;
	const right = `${spellingName(parent)} major`;
	const wrong = ['P1', 'M2', 'M3', 'P4', 'P5', 'M6', 'M7'].map((i) => below(tonic, iv(i))).filter((x) => x && Math.abs(x.acc) <= 1).map((x) => `${spellingName(x!)} major`);
	const degree = ['P1', 'M2', 'M3', 'P4', 'P5', 'M6', 'M7'].indexOf(TO_PARENT[mode]) + 1;
	return choose(`${spellingName(tonic)} ${modeName(mode)}: notes of which major scale?`, right, distractors(random, right, wrong, 3), {
		explain: `${modeName(mode)} starts on degree ${degree} of its parent major scale: ${spellingName(tonic)} is degree ${degree} of ${right}.`,
		noPiano: true,
	}, random);
}

function colorQuestion(mode: Mode, random: Random): Question {
	const right = modeName(mode);
	return choose(`Which mode: ${SHORT_COLOR[mode]}?`, right, distractors(random, right, MODES.filter((m) => m !== 'ionian' && m !== 'aeolian').map(modeName), 3), {
		explain: `${right}: ${COLOR[mode]}.`,
		noPiano: true,
	}, random);
}

const TONICS = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'Bb3', 'Eb4'].map(n);
const COLOR_MODES: readonly Mode[] = ['dorian', 'phrygian', 'lydian', 'mixolydian', 'locrian'];


const fixed = (tonic: string, mode: Mode) => playMode(n(tonic), mode)!;

export const MODES_TOPIC: TopicDef = {
	name: 'Modes and more',
	tagline: 'Modes, pentatonic and blues scales, symmetric scales.',
	labels: 'c',
	lessons: [
		{
			id: 'modes',
			title: 'The modes',
			summary: 'Seven scales from the white keys',
			pages: [
				{
					text: [
						'Play the white keys from **D to D**: the same notes as C major, but with D as home. It sounds different, because the half steps fall in other places. Each starting letter gives a **mode**:',
						'**Ionian** (C, = major) · **Dorian** (D) · **Phrygian** (E) · **Lydian** (F) · **Mixolydian** (G) · **Aeolian** (A, = natural minor) · **Locrian** (B).',
					],
					marks: scaleNotes(n('D4'), 'dorian')!.map(midiOf),
					sound: melody(scaleNotes(n('D4'), 'dorian')!.map(midiOf)),
					range: [60, 83],
				},
				{ text: [], task: fixed('D4', 'dorian') },
				{ text: [], task: fixed('G4', 'mixolydian') },
			],
		},
		{
			// (stored with completed lessons: stays as first written)
			id: 'colours',
			title: 'Mode colors',
			summary: 'One note makes the difference',
			pages: [
				{
					text: [
						'Compare each mode with major or natural minor on the same tonic. **Lydian** = major with a **raised 4th**; **Mixolydian** = major with a **lowered 7th**.',
						'**Dorian** = natural minor with a **raised 6th**; **Phrygian** = natural minor with a **lowered 2nd**; **Locrian** = natural minor with a **lowered 2nd and 5th**. That one note is the mode’s color.',
					],
					noPiano: true,
				},
				{ text: [], task: choose('Which mode is major with a lowered 7th?', 'Mixolydian', ['Lydian', 'Dorian', 'Ionian'], { explain: 'Mixolydian: G A B C D E F (major on G, but F instead of F♯).', noPiano: true }) },
				{ text: [], task: choose('Which mode is natural minor with a raised 6th?', 'Dorian', ['Phrygian', 'Aeolian', 'Locrian'], { explain: 'Dorian: D E F G A B C (D minor, but B instead of B♭).', noPiano: true }) },
			],
		},
		{
			id: 'any-note',
			title: 'Modes on any note',
			summary: 'Parent scale, or color note',
			pages: [
				{
					text: [
						'Two ways to build a mode on any note. **Parent scale**: Dorian starts on degree 2 of a major scale, so **E Dorian** uses the notes of **D major** (E F♯ G A B C♯ D).',
						'**Color note**: start from major or minor and change one note: **D Lydian** = D major with **G♯** instead of G.',
					],
					marks: scaleNotes(n('D4'), 'lydian')!.map(midiOf),
					range: [60, 83],
				},
				{ text: [], task: fixed('D4', 'lydian') },
				{ text: [], task: fixed('E4', 'dorian') },
			],
		},
		{
			id: 'pentatonic',
			title: 'Pentatonic scales',
			summary: 'Five notes, no half steps',
			pages: [
				{
					text: [
						'The **major pentatonic** takes degrees **1 2 3 5 6** of the major scale: C D E G A. The **minor pentatonic** takes **1 ♭3 4 5 ♭7** of minor: A C D E G. No half steps, so nothing clashes: they are the basis of countless melodies and solos.',
						'The **black keys alone** are a pentatonic scale: G♭ major pentatonic, or E♭ minor pentatonic.',
					],
					marks: [61, 63, 66, 68, 70],
					sound: melody([66, 68, 70, 73, 75, 78]),
					range: [60, 83],
				},
				{ text: [], task: playScale(n('C4'), 'major-pentatonic', 'degrees 1 2 3 5 6 of C major')! },
				{ text: [], task: playScale(n('A4'), 'minor-pentatonic', 'degrees 1 ♭3 4 5 ♭7')! },
			],
		},
		{
			id: 'blues',
			title: 'Blues',
			summary: 'The blue note, the 12-bar form',
			pages: [
				{
					text: [
						'The **blues scale** is the minor pentatonic plus the **♭5**, the "blue note": C E♭ F **G♭** G B♭ C.',
						'The **12-bar blues** uses three dominant 7th chords: **I7 I7 I7 I7 | IV7 IV7 I7 I7 | V7 IV7 I7 I7**. In C: C7, F7, G7.',
					],
					marks: scaleNotes(n('C4'), 'blues')!.map(midiOf),
					range: [60, 83],
				},
				{ text: [], task: playScale(n('C4'), 'blues', 'minor pentatonic plus ♭5')! },
				{ text: [], task: choose('In a 12-bar blues in G, which chord is in measure 5?', 'C7', ['G7', 'D7', 'F7'], { explain: 'Measures 5–6 are IV7: in G, C7.', noPiano: true }) },
			],
		},
		{
			id: 'symmetric',
			title: 'Symmetric scales',
			summary: 'Whole-tone, diminished, chromatic',
			pages: [
				{
					text: [
						'The **whole-tone** scale is six whole steps: C D E F♯ G♯ A♯. Every note is like every other: it sounds dreamy and unresolved. There are only two different ones.',
						'The **diminished** (octatonic) scale alternates whole and half steps: C D E♭ F G♭ A♭ A B. The **chromatic** scale uses all twelve keys.',
					],
					marks: scaleNotes(n('C4'), 'whole-tone')!.map(midiOf),
					sound: melody(scaleNotes(n('C4'), 'whole-tone')!.map(midiOf)),
					range: [60, 83],
				},
				{ text: [], task: playScale(n('C4'), 'whole-tone', 'whole steps only')! },
			],
		},
	],
	levels: [
		{
			points: 1, text: 'Name the white-key modes', after: 'modes',
			how: 'Hear a scale on the white keys, from the marked note: choose its mode (C Ionian, D Dorian, E Phrygian, F Lydian, G Mixolydian, A Aeolian, B Locrian).',
		},
		{
			points: 2, text: 'Parent scales and colors', after: 'colours',
			how: 'Choose the major scale whose notes a mode uses (its parent), or the mode from its color: how it differs from major or natural minor.',
		},
		{
			points: 3, text: 'Play a mode on any note', after: 'any-note',
			how: '**G Mixolydian ↑**: play the mode upward from its note to the octave (8 keys), in any octave.',
		},
		{
			points: 4, text: 'Modes by their color note', after: 'any-note',
			how: 'A scale is shown (Hear it plays it), or described by its color note: choose its mode.',
		},
		{
			points: 5, text: 'Pentatonic, blues, whole-tone', after: 'symmetric',
			how: 'Play the scale named upward, from its note to the octave, in any octave: pentatonic (5 notes), blues (minor pentatonic plus ♭5) or whole-tone (whole steps only).',
		},
	],
	drill: (rank, random) => DRILLS[rank - 1]!(random),
};

const OTHER: readonly [ScaleType, string][] = [
	['major-pentatonic', 'degrees 1 2 3 5 6'],
	['minor-pentatonic', 'degrees 1 ♭3 4 5 ♭7'],
	['blues', 'minor pentatonic plus ♭5'],
	['whole-tone', 'whole steps only'],
];

const DRILLS: readonly ((random: Random) => Question[])[] = [
	(random) => rounds(random, MODES, ROUND_LENGTH, (m) => whiteModeQuestion(m, random)),
	(random) => rounds(random, COLOR_MODES, ROUND_LENGTH, (m, i) => (i % 2 ? colorQuestion(m, random) : retry(() => parentQuestion(random.pick(TONICS), m, random)))),
	(random) => rounds(random, COLOR_MODES, ROUND_LENGTH, (m) => retry(() => playMode(random.pick(TONICS), m))),
	(random) =>
		rounds(random, COLOR_MODES, ROUND_LENGTH, (m, i) => {
			if (i % 2) return colorQuestion(m, random);
			const tonic = random.pick(TONICS);
			const notes = scaleNotes(tonic, m)!;
			const right = `${spellingName(tonic)} ${modeName(m)}`;
			return choose('Which mode?', right, distractors(random, right, COLOR_MODES.map((x) => `${spellingName(tonic)} ${modeName(x)}`), 3), {
				staff: { clef: 'treble', notes: notes.map((x) => [noteName(x, 'ascii')]) },
				sound: melody(notes.map(midiOf)),
				explain: `${spelled(notes)}: ${COLOR[m]}.`,
				noPiano: true,
			}, random);
		}),
	(random) => rounds(random, OTHER, ROUND_LENGTH, ([type, why]) => retry(() => playScale(random.pick(TONICS), type, why))),
];

