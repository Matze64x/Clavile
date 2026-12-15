/** Topic 7: chords — triads, inversions, seventh chords, suspended and added-tone chords. */
import { chordNotes, chordSymbol, CHORDS, invertedNotes, INVERSION_NAMES, slashSymbol, type Chord, type ChordType } from '../../music/chords';
import { midiOf, n, noteName, spellingName } from '../../music/notes';
import { choose, distractors, playChord, retry, rounds, spelled } from '../ask';
import { chordSound, ROUND_LENGTH, type Question } from '../quiz';
import type { Random } from '../random';
import type { TopicDef } from '../topic';

const STRUCTURE: Partial<Record<ChordType, string>> = {
	maj: 'a major 3rd, then a minor 3rd on top (root, major 3rd, perfect 5th)',
	min: 'a minor 3rd, then a major 3rd on top (root, minor 3rd, perfect 5th)',
	dim: 'two minor 3rds (root, minor 3rd, diminished 5th)',
	aug: 'two major 3rds (root, major 3rd, augmented 5th)',
	maj7: 'a major triad plus a major 7th',
	'7': 'a major triad plus a minor 7th',
	m7: 'a minor triad plus a minor 7th',
	m7b5: 'a diminished triad plus a minor 7th',
	dim7: 'a diminished triad plus a diminished 7th: all minor 3rds',
	sus2: 'root, major 2nd and perfect 5th: the 3rd is replaced by the 2nd',
	sus4: 'root, perfect 4th and perfect 5th: the 3rd is replaced by the 4th',
	add9: 'a major triad plus a 9th (the 2nd an octave up), without a 7th',
	'9': 'a dominant 7th chord plus a major 9th',
};


function chordExplain(chord: Chord): string {
	const notes = chordNotes(chord)!;
	return `${chordSymbol(chord.root, chord.type)} (${CHORDS[chord.type].name}) = ${spelled(notes)}: ${STRUCTURE[chord.type] ?? ''}.`;
}

/** Play a chord in any position (or, with an inversion, with that note in the bass) */
function buildChord(root: string, type: ChordType, inversion = 0): Question | null {
	const chord = { root: n(root), type };
	const notes = invertedNotes(chord, inversion);
	if (!notes || notes.some((x) => Math.abs(x.acc) > 1)) return null;
	const symbol = inversion ? slashSymbol(chord, inversion) : chordSymbol(chord.root, type);
	return playChord(`Play ${symbol}`, notes, {
		bass: inversion > 0,
		explain: chordExplain(chord) + (inversion ? ` ${capitalized(INVERSION_NAMES[inversion]!)}: ${spellingName(notes[0]!)} in the bass, the others above.` : ' Any octave and order count.'),
	});
}

/** Name a chord shown on the staff and piano */
function nameChord(root: string, type: ChordType, random: Random, types: readonly ChordType[]): Question | null {
	const chord = { root: n(root), type };
	const notes = chordNotes(chord);
	if (!notes || notes.some((x) => Math.abs(x.acc) > 1)) return null;
	const right = chordSymbol(chord.root, type);
	// (the same type on another of its notes is a fair trap, except for the symmetric chords:
	// C+ = E+ = G♯+ and C°7 = E♭°7 … on the keys, only the spelling tells them apart)
	const symmetric = type === 'aug' || type === 'dim7';
	const wrong = [...types.map((t) => chordSymbol(chord.root, t)), ...(symmetric ? [] : [chordSymbol(notes[1]!, type), chordSymbol(notes[2]!, type)])];
	return choose('Which chord?', right, distractors(random, right, wrong, 3), {
		staff: { clef: 'treble', notes: [notes.map((x) => noteName(x, 'ascii'))] },
		marks: notes.map(midiOf),
		sound: chordSound(notes.map(midiOf)),
		explain: chordExplain(chord),
	}, random);
}

const ROOTS = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B3', 'Bb3', 'Eb4', 'Ab3', 'F#4', 'Db4'];


const capitalized = (text: string) => text[0]!.toUpperCase() + text.slice(1);

const fixed = (root: string, type: ChordType, inversion = 0) => buildChord(root, type, inversion)!;

export const CHORDS_TOPIC: TopicDef = {
	name: 'Chords',
	tagline: 'Triads and seventh chords: build, name and invert them.',
	labels: 'c',
	lessons: [
		{
			id: 'triads',
			title: 'Major triads',
			summary: 'Root, 3rd, 5th: stacked thirds',
			pages: [
				{
					text: [
						'A **chord** is several notes sounding together. The basic chord, the **triad**, stacks two 3rds: a **root**, the **3rd** above it and the **5th** above it. On the keys: play one, skip one, play one, skip one, play one.',
						'A **major triad** has a **major 3rd** (4 half steps) at the bottom and a **minor 3rd** (3) on top: **C E G**. Chord symbols name major triads by their root alone: **C**.',
					],
					marks: [60, 64, 67],
					range: [60, 83],
					sound: chordSound([60, 64, 67]),
				},
				{ text: ['Tap the keys to choose them, then Check. Any octave and order count.'], task: fixed('C4', 'maj') },
				{ text: [], task: fixed('F4', 'maj') },
				{ text: [], task: fixed('D4', 'maj') },
			],
		},
		{
			id: 'minor-triads',
			title: 'Minor triads',
			summary: 'Lower the 3rd',
			pages: [
				{
					text: [
						'A **minor triad** swaps the 3rds: a **minor 3rd** below, a **major 3rd** on top: **C E♭ G**. It sounds darker. Symbol: **Cm**.',
						'From a major triad, lower the 3rd by a half step to get the minor triad.',
					],
					marks: [60, 63, 67],
					range: [60, 83],
					sound: chordSound([60, 63, 67]),
				},
				{ text: [], task: fixed('A4', 'min') },
				{ text: [], task: fixed('E4', 'min') },
				{ text: [], task: fixed('C4', 'min') },
			],
		},
		{
			id: 'dim-aug',
			title: 'Diminished and augmented',
			summary: 'Two minor 3rds; two major 3rds',
			pages: [
				{
					text: [
						'A **diminished triad** stacks **two minor 3rds**: B D F. Its 5th is diminished. Symbol: **B°** (or Bdim). It sounds tense.',
						'An **augmented triad** stacks **two major 3rds**: C E G♯. Its 5th is augmented. Symbol: **C+** (or Caug). It sounds unresolved, floating.',
					],
					marks: [71, 74, 77],
					range: [60, 83],
					sound: chordSound([71, 74, 77]),
				},
				{ text: [], task: fixed('B3', 'dim') },
				{ text: [], task: fixed('C4', 'aug') },
			],
		},
		{
			id: 'inversions',
			title: 'Inversions',
			summary: 'The 3rd or 5th in the bass: C/E, C/G',
			pages: [
				{
					text: [
						'A chord is in **root position** when its root is the lowest note. With the **3rd in the bass** it is in **first inversion** (E G C); with the **5th in the bass**, **second inversion** (G C E).',
						'Chord symbols write the bass after a slash: **C/E**, **C/G**. On the piano, inversions keep your hand close when chords change.',
					],
					marks: [64, 67, 72],
					range: [60, 83],
					sound: chordSound([64, 67, 72]),
				},
				{ text: ['Now the lowest key you choose must be the bass note.'], task: fixed('C4', 'maj', 1) },
				{ text: [], task: fixed('F4', 'maj', 2) },
				{ text: [], task: fixed('A4', 'min', 1) },
			],
		},
		{
			id: 'sevenths',
			title: 'Seventh chords',
			summary: 'maj7, 7, m7, ø7, °7',
			pages: [
				{
					text: [
						'Add another 3rd on top of a triad and you get a **seventh chord**: root, 3rd, 5th, 7th. The five common ones, on C:',
						'**Cmaj7** C E G B (major triad + major 7th) · **C7** C E G B♭ (major triad + minor 7th: the **dominant 7th**) · **Cm7** C E♭ G B♭ · **Cø7** C E♭ G♭ B♭ (half-diminished, also Cm7♭5) · **C°7** C E♭ G♭ B𝄫 (diminished 7th, all minor 3rds; B𝄫 is the key A).',
					],
					marks: [60, 64, 67, 70],
					range: [60, 83],
					sound: chordSound([60, 64, 67, 70]),
				},
				{ text: [], task: fixed('G4', '7') },
				{ text: [], task: fixed('D4', 'm7') },
				{ text: [], task: fixed('F4', 'maj7') },
				{ text: [], task: fixed('B3', 'm7b5') },
			],
		},
		{
			id: 'sus-add',
			title: 'Suspended, added and extended chords',
			summary: 'sus2, sus4, add9, 9',
			pages: [
				{
					text: [
						'**Suspended** chords replace the 3rd: **Csus4** C F G, **Csus2** C D G. Without a 3rd they are neither major nor minor, and often move on to the triad (Csus4 → C).',
						'**Cadd9** adds a 9th to the triad (C E G D) without a 7th. A **9th chord** stacks another 3rd on a seventh chord: **C9** = C E G B♭ D.',
					],
					marks: [60, 65, 67],
					range: [60, 83],
					sound: chordSound([60, 65, 67]),
				},
				{ text: [], task: fixed('C4', 'sus4') },
				{ text: [], task: fixed('G4', 'sus2') },
				{ text: [], task: fixed('C4', 'add9') },
			],
		},
	],
	levels: [
		{
			points: 1, text: 'Major and minor triads', after: 'minor-triads',
			how: '**Play Bm**: tap the chord’s keys, then Check. A letter alone is major, **m** minor. Any octave and order count.',
		},
		{
			points: 2, text: 'Diminished and augmented too', after: 'dim-aug',
			how: 'Tap the chord’s keys, then Check. Letter alone: major, **m** minor, **°** diminished, **+** augmented. Any octave and order count.',
		},
		{
			points: 3, text: 'Name the chord', after: 'dim-aug',
			how: 'A chord is shown on the staff (Hear it plays it): choose its name.',
		},
		{
			points: 4, text: 'Inversions', after: 'inversions',
			how: '**Play A/E**: the chord before the slash, with the note after it lowest (in the bass); the other notes above, in any order.',
		},
		{
			points: 5, text: 'Seventh chords', after: 'sevenths',
			how: 'Play the seventh chord, or name one shown. **7** dominant 7th, **maj7** major 7th, **m7** minor 7th, **ø7** half-diminished, **°7** diminished 7th.',
		},
		{
			points: 6, text: 'Inverted sevenths, sus and add9', after: 'sus-add',
			how: 'Play the chord named: a slash puts that note in the bass; **sus2**/**sus4** replace the 3rd with a 2nd or 4th; **add9** adds the 9th (the 2nd an octave up), without a 7th.',
		},
	],
	drill: (rank, random) => DRILLS[rank - 1]!(random),
};

const TRIADS: readonly ChordType[] = ['maj', 'min', 'dim', 'aug'];
const SEVENTHS: readonly ChordType[] = ['maj7', '7', 'm7', 'm7b5', 'dim7'];

const DRILLS: readonly ((random: Random) => Question[])[] = [
	(random) => rounds(random, ['maj', 'min'] as const, ROUND_LENGTH, (t) => retry(() => buildChord(random.pick(ROOTS), t))),
	(random) => rounds(random, TRIADS, ROUND_LENGTH, (t) => retry(() => buildChord(random.pick(ROOTS), t))),
	(random) => rounds(random, TRIADS, ROUND_LENGTH, (t) => retry(() => nameChord(random.pick(ROOTS), t, random, TRIADS))),
	(random) => rounds(random, [1, 2], ROUND_LENGTH, (inv) => retry(() => buildChord(random.pick(ROOTS), random.pick(['maj', 'min'] as const), inv))),
	(random) => rounds(random, SEVENTHS, ROUND_LENGTH, (t, i) => retry(() => (i % 3 === 2 ? nameChord(random.pick(ROOTS), t, random, SEVENTHS) : buildChord(random.pick(ROOTS), t)))),
	(random) =>
		rounds(random, [...SEVENTHS.slice(0, 4), 'sus2', 'sus4', 'add9'] as const, ROUND_LENGTH, (t) =>
			retry(() => buildChord(random.pick(ROOTS), t, SEVENTHS.includes(t) ? 1 + random.int(3) : 0)),
		),
];
