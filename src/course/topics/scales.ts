/** Topic 4: scales — major, scale degrees, sharps and flats, spelling, natural/harmonic/melodic minor. */
import { midiOf, n, respell, spellKey, spellingName, type Letter, type Note } from '../../music/notes';
import { DEGREE_NAMES, scaleNotes, SCALES, type ScaleType } from '../../music/scales';
import { choose, chooseInOrder, distractors, playKey, playKeys, rounds } from '../ask';
import { melody, ROUND_LENGTH, type Question } from '../quiz';
import type { Random } from '../random';
import type { TopicDef } from '../topic';

const PATTERNS: Partial<Record<ScaleType, string>> = {
	major: 'W W H W W W H',
	'natural-minor': 'W H W W H W W',
	'harmonic-minor': 'W H W W H W+H H',
	'melodic-minor': 'W H W W W W H',
};

export function scaleText(notes: readonly Note[]): string {
	return notes.map((x) => spellingName(x)).join(' ');
}

/** Play a scale going up from its tonic (any octave), one octave */
export function scaleQuestion(tonic: string, type: ScaleType, prompt?: string): Question {
	const notes = scaleNotes(n(tonic), type)!;
	const name = `${spellingName(notes[0]!)} ${SCALES[type].name}`;
	const pattern = PATTERNS[type];
	return playKeys(prompt ?? `${name} ↑`, notes, {
		anyOctave: true,
		explain: `${name}: ${scaleText(notes)}${pattern ? ` (steps ${pattern})` : ''}.`,
	});
}

/** A wrong spelling of a scale: the same keys with one note respelled, or sharps and flats swapped */
function misspelled(notes: readonly Note[], random: Random): string[] {
	const out: string[] = [];
	const altered = notes.slice(0, 7).map((x, i) => [x, i] as const).filter(([x]) => x.acc !== 0);
	for (const [x, i] of altered.length ? altered : notes.slice(0, 7).map((x, i) => [x, i] as const)) {
		for (const letter of [x.letter - 1, x.letter + 1]) {
			const other = respell(x, (((letter % 7) + 7) % 7) as Letter);
			if (!other) continue;
			const copy = notes.slice(0, 7).map((y, j) => (j === i ? other : y));
			out.push(scaleText(copy));
		}
	}
	for (const prefer of ['sharp', 'flat'] as const) out.push(notes.slice(0, 7).map((x) => spellingName(spellKey(midiOf(x), prefer))).join(' '));
	return random.shuffle(out);
}

function spellingQuestion(tonic: string, type: ScaleType, random: Random): Question {
	const notes = scaleNotes(n(tonic), type)!;
	const right = scaleText(notes.slice(0, 7));
	const name = `${spellingName(notes[0]!)} ${SCALES[type].name}`;
	return choose(`${name}, spelled right?`, right, distractors(random, right, misspelled(notes, random), 3), {
		explain: `Each letter appears once: ${right}.`,
		marks: notes.slice(0, 7).map(midiOf),
	}, random);
}

function degreeQuestion(tonic: string, degree: number, random: Random): Question {
	const notes = scaleNotes(n(tonic), 'major')!;
	const target = notes[degree - 1]!;
	const right = spellingName(target);
	const wrong = [...notes.slice(0, 7).filter((_, i) => i !== degree - 1).map((x) => spellingName(x)), spellingName(spellKey(midiOf(target), target.acc > 0 ? 'flat' : 'sharp'))];
	return choose(`${spellingName(notes[0]!)} major: degree ${degree} (${DEGREE_NAMES[degree - 1]})?`, right, distractors(random, right, wrong, 3), {
		explain: `${spellingName(notes[0]!)} major: ${scaleText(notes.slice(0, 7))}. Degree ${degree} is ${right}.`,
	}, random);
}

const SHARP_MAJORS = ['C4', 'G4', 'D4', 'A4', 'E4'];
const FLAT_MAJORS = ['F4', 'Bb4', 'Eb4', 'Ab4'];
const ALL_MAJORS = ['C4', 'G4', 'D4', 'A4', 'E4', 'B4', 'F#4', 'C#4', 'F4', 'Bb4', 'Eb4', 'Ab4', 'Db4', 'Gb4', 'Cb4'];
const MINORS = ['A4', 'E4', 'B4', 'F#4', 'C#4', 'D4', 'G4', 'C4', 'F4'];

export const SCALES_TOPIC: TopicDef = {
	name: 'Scales',
	tagline: 'Major and minor scales, built from whole and half steps.',
	labels: 'c',
	lessons: [
		{
			id: 'major',
			title: 'The major scale',
			summary: 'W W H W W W H, from C on the white keys',
			pages: [
				{
					text: [
						'A **scale** is a set of notes in order, going up from a home note, the **tonic**. The **major scale** has seven notes, one of each letter, then the tonic again an octave up.',
						'Its steps follow a fixed pattern: **whole, whole, half, whole, whole, whole, half** (W W H W W W H). From C, that gives exactly the white keys: the half steps fall on E–F and B–C.',
					],
					marks: scaleNotes(n('C4'), 'major')!.map(midiOf),
					range: [60, 83],
					sound: melody(scaleNotes(n('C4'), 'major')!.map(midiOf)),
				},
				{ text: ['Play it yourself: each key in turn.'], task: scaleQuestion('C4', 'major') },
			],
		},
		{
			id: 'degrees',
			title: 'Scale degrees',
			summary: 'Tonic, dominant, leading note …',
			pages: [
				{
					text: [
						'Each note of a scale has a number, its **degree** (1 to 7), and a name: 1 **tonic**, 2 **supertonic**, 3 **mediant**, 4 **subdominant**, 5 **dominant**, 6 **submediant**, 7 **leading note** (US: leading tone), so called because it leads up to the tonic, a half step above.',
						'The tonic and dominant are the most important: in C major, C and G.',
					],
					marks: [60, 67],
					range: [60, 83],
				},
				{ text: [], task: playKey('Play the dominant (5th degree) of C major.', 'G4', { anyOctave: true, explain: 'C D E F G: the 5th degree of C major is G.', range: [60, 83] }) },
				{ text: [], task: playKey('Play the leading note of C major.', 'B4', { anyOctave: true, explain: 'The 7th degree, a half step below the tonic: B.', range: [60, 83] }) },
				{
					text: [],
					task: chooseInOrder('What is the 4th degree called?', ['mediant', 'subdominant', 'dominant'], 'subdominant', { explain: 'The 4th degree is the subdominant (one step below the dominant).', noPiano: true }),
				},
			],
		},
		{
			id: 'sharps',
			title: 'Major scales with sharps',
			summary: 'G, D, A, E major',
			pages: [
				{
					text: [
						'Start the major pattern on **G**: G A B C D E, then a whole step up from E lands on **F♯**, and a half step to G. So G major has one sharp: **F♯**.',
						'From D you need **F♯ and C♯**; from A three sharps (F♯ C♯ G♯); from E four (F♯ C♯ G♯ D♯). Each new scale a 5th higher keeps the old sharps and adds one.',
					],
					marks: scaleNotes(n('G4'), 'major')!.map(midiOf),
					range: [60, 83],
				},
				{ text: [], task: scaleQuestion('G4', 'major') },
				{ text: [], task: scaleQuestion('D4', 'major') },
				{ text: [], task: scaleQuestion('A4', 'major') },
			],
		},
		{
			id: 'flats',
			title: 'Major scales with flats',
			summary: 'F, B♭, E♭, A♭ major',
			pages: [
				{
					text: [
						'From **F**, the pattern needs **B♭**: F G A, then a half step to B♭ (not B). So F major has one flat.',
						'B♭ major has B♭ and E♭; E♭ major adds A♭; A♭ major adds D♭. Each new scale a 5th lower keeps the old flats and adds one.',
					],
					marks: scaleNotes(n('F4'), 'major')!.map(midiOf),
					range: [60, 83],
				},
				{ text: [], task: scaleQuestion('F4', 'major') },
				{ text: [], task: scaleQuestion('Bb4', 'major') },
				{ text: [], task: scaleQuestion('Eb4', 'major') },
			],
		},
		{
			id: 'spelling',
			title: 'Spelling a scale',
			summary: 'Every letter once: why F♯ major has E♯',
			pages: [
				{
					text: [
						'On the piano, a scale is just keys; on paper, each note needs a name. The rule: **every letter appears exactly once**, in order.',
						'F♯ major: F♯ G♯ A♯ B C♯ D♯ **E♯**: the key we’d usually call F is written E♯, because F is already taken. G♭ major has **C♭**, not B.',
						'That is why there are **15 major keys** for 12 keys of the piano: three of them sound alike but are written differently: B = C♭, F♯ = G♭, C♯ = D♭.',
					],
					marks: scaleNotes(n('F#4'), 'major')!.slice(0, 7).map(midiOf),
					range: [60, 83],
				},
				{
					text: [],
					task: choose('Which is F♯ major, spelled right?', 'F♯ G♯ A♯ B C♯ D♯ E♯', ['F♯ G♯ A♯ B C♯ D♯ F', 'G♭ A♭ B♭ B D♭ E♭ F'], { explain: 'One of each letter: F♯ G♯ A♯ B C♯ D♯ E♯.' }),
				},
				{
					text: [],
					task: choose('Which is D♭ major, spelled right?', 'D♭ E♭ F G♭ A♭ B♭ C', ['C♯ D♯ F F♯ G♯ A♯ C', 'D♭ E♭ F F♯ A♭ B♭ C'], { explain: 'One of each letter: D♭ E♭ F G♭ A♭ B♭ C.' }),
				},
			],
		},
		{
			id: 'natural-minor',
			title: 'The natural minor scale',
			summary: 'W H W W H W W; A minor and its relative C major',
			pages: [
				{
					text: [
						'The **natural minor** scale follows **W H W W H W W**. From **A** it uses only white keys: A B C D E F G A. It sounds darker than major: its 3rd is lower.',
						'A minor has the same notes as C major, starting on C major’s 6th degree. Such a pair is called **relative**: A minor is the relative minor of C major. Its 7th, G, is a whole step below the tonic: the **subtonic**.',
					],
					marks: scaleNotes(n('A4'), 'natural-minor')!.map(midiOf),
					range: [60, 83],
					sound: melody(scaleNotes(n('A4'), 'natural-minor')!.map(midiOf)),
				},
				{ text: [], task: scaleQuestion('A4', 'natural-minor') },
				{ text: [], task: scaleQuestion('E4', 'natural-minor') },
				{ text: [], task: scaleQuestion('D4', 'natural-minor') },
			],
		},
		{
			id: 'harmonic-melodic',
			title: 'Harmonic and melodic minor',
			summary: 'A raised 7th; a raised 6th and 7th going up',
			pages: [
				{
					text: [
						'**Harmonic minor** raises the 7th a half step: in A minor, G becomes **G♯**, a leading note a half step below the tonic. Between F and G♯ is a step and a half.',
						'**Melodic minor** smooths that gap: going up it raises both the 6th and 7th (A B C D E **F♯ G♯** A); going down it is usually played as natural minor. (In jazz it stays the same both ways.)',
					],
					marks: scaleNotes(n('A4'), 'harmonic-minor')!.map(midiOf),
					range: [60, 83],
				},
				{ text: [], task: scaleQuestion('A4', 'harmonic-minor') },
				{ text: [], task: scaleQuestion('A4', 'melodic-minor', 'Play A melodic minor going up.') },
				{ text: [], task: scaleQuestion('D4', 'harmonic-minor') },
			],
		},
	],
	levels: [
		{
			points: 1, text: 'C, G and F major', after: 'major',
			how: '**C major ↑**: play the scale named upward, from its tonic to the tonic an octave higher (8 keys), in any octave. Major: whole, whole, half, whole, whole, whole, half.',
		},
		{
			points: 2, text: 'Majors up to 4 sharps or flats', after: 'flats',
			how: '**D major ↑**: play the major scale named upward, tonic to tonic (8 keys), in any octave. Mind the sharps or flats of its key.',
		},
		{
			points: 3, text: 'All 15 major keys, spelled', after: 'spelling',
			how: 'Play the major scale named upward, tonic to tonic, in any octave; or choose the spelling where each letter appears once, with the key’s sharps or flats.',
		},
		{
			points: 4, text: 'Natural minor', after: 'natural-minor',
			how: '**A natural minor ↑**: play the natural minor scale upward, tonic to tonic (8 keys), in any octave. Steps: whole, half, whole, whole, half, whole, whole.',
		},
		{
			points: 5, text: 'Harmonic and melodic minor', after: 'harmonic-melodic',
			how: 'Play the minor scale named upward, tonic to tonic, in any octave. Harmonic minor raises the 7th; melodic minor (going up) raises the 6th and the 7th.',
		},
		{
			points: 6, text: 'Degrees in any key', after: 'spelling',
			how: '**G major: degree 5 (dominant)?**: count up the major scale from its tonic (degree 1) and choose the note at that degree.',
		},
	],
	drill: (rank, random) => DRILLS[rank - 1]!(random),
};

const DRILLS: readonly ((random: Random) => Question[])[] = [
	(random) => rounds(random, ['C4', 'G4', 'F4'], ROUND_LENGTH, (t) => scaleQuestion(t, 'major')),
	(random) => rounds(random, [...SHARP_MAJORS, ...FLAT_MAJORS], ROUND_LENGTH, (t) => scaleQuestion(t, 'major')),
	(random) => rounds(random, ALL_MAJORS, ROUND_LENGTH, (t, i) => (i % 2 ? spellingQuestion(t, 'major', random) : scaleQuestion(t, 'major'))),
	(random) => rounds(random, MINORS, ROUND_LENGTH, (t) => scaleQuestion(t, 'natural-minor')),
	(random) => rounds(random, MINORS, ROUND_LENGTH, (t, i) => scaleQuestion(t, i % 2 ? 'melodic-minor' : 'harmonic-minor', undefined)),
	(random) => rounds(random, ALL_MAJORS, ROUND_LENGTH, (t) => degreeQuestion(t, 2 + random.int(6), random)),
];
