/** Topic 6: intervals — numbers, major/perfect, minor, augmented/diminished, inversions and intervals below, compound. */
import { above, below, intervalName, invert, iv, semitones, type Interval } from '../../music/intervals';
import { midiOf, n, noteName, type Note } from '../../music/notes';
import { choose, distractors, playKey, retry, rounds, withArticle } from '../ask';
import { melody, ROUND_LENGTH, type Question } from '../quiz';
import type { Random } from '../random';
import type { TopicDef } from '../topic';

const halfSteps = (i: Interval) => `${semitones(i)} half step${semitones(i) === 1 ? '' : 's'}`;

/** Play the note an interval above (or below) a marked note */
function playInterval(from: Note, i: Interval, direction: 'above' | 'below' = 'above'): Question | null {
	const to = (direction === 'above' ? above : below)(from, i);
	if (!to || Math.abs(to.acc) > 1) return null;
	return playKey(`${noteName(from)} ${intervalName(i)} ${direction === 'above' ? '↑' : '↓'}`, to, {
		explain: `${direction === 'above' ? 'Up' : 'Down'} ${halfSteps(i)} from ${noteName(from)}, counting ${i.number} letters: ${noteName(to)}.`,
		marks: [midiOf(from)],
		labels: 'c',
	});
}

const NAMES = ['P1', 'm2', 'M2', 'm3', 'M3', 'P4', 'A4', 'd5', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8', 'A2', 'A5', 'd7', 'd4'].map(iv);

/** Name the interval between two notes on the staff */
function nameInterval(from: Note, i: Interval, random: Random): Question | null {
	const to = above(from, i);
	if (!to || Math.abs(to.acc) > 1) return null;
	const right = intervalName(i);
	// the traps: same keys, other spelling (A2 / m3); same letters, other quality
	const near = NAMES.filter((x) => x.number === i.number || semitones(x) === semitones(i) || Math.abs(x.number - i.number) === 1).map(intervalName);
	return choose('Which interval?', right, distractors(random, right, near, 3), {
		staff: { clef: midiOf(from) < 60 ? 'bass' : 'treble', notes: [[noteName(from, 'ascii'), noteName(to, 'ascii')]] },
		explain: `${noteName(from)} up to ${noteName(to)}: ${i.number} letters and ${halfSteps(i)}: ${withArticle(right)}.`,
		marks: [midiOf(from), midiOf(to)],
		sound: melody([midiOf(from), midiOf(to)]),
	}, random);
}

function inversionQuestion(i: Interval, random: Random): Question {
	const inv = invert(i)!;
	const right = intervalName(inv);
	const wrong = NAMES.filter((x) => x.number === inv.number || x.number === i.number).map(intervalName);
	return choose(`Inversion of ${withArticle(intervalName(i))}?`, right, distractors(random, right, wrong, 3), {
		explain: `The numbers add up to 9 (${i.number} + ${inv.number}), and ${i.quality === 'P' ? 'perfect stays perfect' : 'the quality flips (major ↔ minor, augmented ↔ diminished)'}: ${right}. Half steps add up to 12.`,
		noPiano: true,
	}, random);
}

/** Starting notes that keep the answers on plain sharps and flats */
const STARTS = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'Bb3', 'Eb4', 'B3', 'F#4', 'Ab3'].map(n);

/** Repeats `make` (on random inputs) until it gives a question: some combinations would need double sharps */

export const INTERVALS: TopicDef = {
	name: 'Intervals',
	tagline: 'The distance between two notes, by letters and half steps.',
	labels: 'c',
	lessons: [
		{
			id: 'numbers',
			title: 'Interval numbers',
			summary: 'Count the letters, both ends included',
			pages: [
				{
					text: [
						'An **interval** is the distance between two notes. Its **number** counts the letters from one to the other, **both included**: C up to E is a **3rd** (C D E), C up to G a **5th**.',
						'The same note twice is a **unison** (1st); C to the next C is an **octave** (8th). On the staff: line to next line (or space to next space) is a 3rd.',
					],
					staff: { clef: 'treble', notes: [['C4', 'E4'], ['C4', 'G4'], ['C4', 'C5']] },
					range: [60, 83],
				},
				{ text: [], task: choose('C up to F is a …', '4th', ['3rd', '5th', '6th'], { explain: 'C D E F: four letters, a 4th.', marks: [60, 65] }) },
				{ text: [], task: choose('D up to B is a …', '6th', ['5th', '7th', '4th'], { explain: 'D E F G A B: six letters, a 6th.', marks: [62, 71] }) },
			],
		},
		{
			id: 'major-perfect',
			title: 'Major and perfect intervals',
			summary: 'From the tonic of a major scale',
			pages: [
				{
					text: [
						'Measure from the tonic of a **major scale** up to each of its notes. The **unison, 4th, 5th and octave** are called **perfect**; the **2nd, 3rd, 6th and 7th** are **major**.',
						'In half steps: M2 = 2, **M3 = 4**, **P4 = 5**, **P5 = 7**, M6 = 9, M7 = 11, P8 = 12. Count them on the keys.',
					],
					marks: [60, 64, 67],
					range: [60, 83],
				},
				{ text: [], task: playInterval(n('D4'), iv('M3'))! },
				{ text: [], task: playInterval(n('A4'), iv('P5'))! },
				{ text: [], task: playInterval(n('F4'), iv('P4'))! },
			],
		},
		{
			id: 'minor',
			title: 'Minor intervals',
			summary: 'A half step smaller than major',
			pages: [
				{
					text: [
						'Make a major interval **a half step smaller**, keeping the letters, and it becomes **minor**: C–E is a major 3rd, **C–E♭** a minor 3rd.',
						'In half steps: **m2 = 1**, **m3 = 3**, m6 = 8, m7 = 10. Perfect intervals have no minor form.',
					],
					marks: [60, 63],
					range: [60, 83],
				},
				{ text: [], task: playInterval(n('E4'), iv('m3'))! },
				{ text: [], task: playInterval(n('C4'), iv('m7'))! },
				{ text: [], task: playInterval(n('B3'), iv('m2'))! },
			],
		},
		{
			id: 'augmented-diminished',
			title: 'Augmented and diminished',
			summary: 'One more, one less; the tritone',
			pages: [
				{
					text: [
						'A major or perfect interval made **a half step larger** is **augmented**; a minor or perfect interval made **a half step smaller** is **diminished**.',
						'Six half steps, half an octave, is the **tritone**: written as an augmented 4th (F–B) or a diminished 5th (B–F), depending on the letters.',
						'The same keys can be different intervals: C–D♯ is an **augmented 2nd** (two letters), C–E♭ a **minor 3rd** (three letters). Spelling decides.',
					],
					staff: { clef: 'treble', notes: [['C4', 'D#4'], ['C4', 'Eb4']] },
					range: [60, 83],
				},
				{ text: [], task: choose('F up to B is a …', 'augmented 4th', ['diminished 5th', 'perfect 4th', 'perfect 5th'], { explain: 'F G A B: four letters, six half steps: an augmented 4th.', staff: { clef: 'treble', notes: [['F4', 'B4']] }, marks: [65, 71] }) },
				{ text: [], task: choose('C up to G♯ is a …', 'augmented 5th', ['minor 6th', 'perfect 5th', 'major 6th'], { explain: 'C to G is five letters (a 5th); a perfect 5th is 7 half steps, this one 8: augmented.', staff: { clef: 'treble', notes: [['C4', 'G#4']] }, marks: [60, 68] }) },
			],
		},
		{
			id: 'inversions',
			title: 'Inversions and intervals below',
			summary: 'Flip it: numbers add up to 9',
			pages: [
				{
					text: [
						'**Invert** an interval by moving its lower note up an octave: C–E (a major 3rd) becomes E–C (a minor 6th). The **numbers add up to 9**; **major ↔ minor**, **augmented ↔ diminished**, **perfect stays perfect**. Half steps add up to 12.',
						'To find a note an interval **below**, count letters downward and match the half steps: a minor 3rd below C is **A** (C B A, 3 half steps).',
					],
					marks: [60, 64, 72],
					range: [60, 83],
				},
				{ text: [], task: choose('What is the inversion of a perfect 4th?', 'perfect 5th', ['perfect 4th', 'diminished 5th', 'augmented 5th'], { explain: '4 + 5 = 9; perfect stays perfect.', noPiano: true }) },
				{ text: [], task: playInterval(n('C5'), iv('m3'), 'below')! },
				{ text: [], task: playInterval(n('G4'), iv('M6'), 'below')! },
			],
		},
		{
			id: 'compound',
			title: 'Compound intervals',
			summary: 'Past the octave: 9ths, 10ths …',
			pages: [
				{
					text: [
						'Intervals wider than an octave are **compound**: a **9th** is an octave plus a 2nd, a **10th** an octave plus a 3rd, a **12th** an octave plus a 5th. Subtract 7 to find the simple interval.',
						'The quality stays the same: C4–E5 is a **major 10th**, like the major 3rd C–E.',
					],
					marks: [60, 76],
					range: [60, 83],
				},
				{ text: [], task: choose('C4 up to D5 is a …', 'major 9th', ['major 2nd', 'major 8th', 'minor 9th'], { explain: 'An octave plus a major 2nd: a major 9th (14 half steps).', marks: [60, 74] }) },
				{ text: [], task: playInterval(n('C4'), iv('M10'))! },
			],
		},
	],
	levels: [
		{
			points: 1, text: '2nds, 3rds and perfect intervals above', after: 'minor',
			how: '**G4 minor 2nd ↑**: start from the marked key and play the note that interval above it (↑ up, ↓ down). Count the letters for the number (G to A is a 2nd), the half steps for the quality.',
		},
		{
			points: 2, text: 'Every interval within an octave', after: 'minor',
			how: '**E♭4 major 7th ↑**: from the marked key, play the note that interval above. The number counts letters, the quality comes from the half steps.',
		},
		{
			points: 3, text: 'Name intervals on the staff', after: 'augmented-diminished',
			how: 'Two notes are shown on the staff (Hear it plays them): choose the interval, the lower note up to the higher.',
		},
		{
			points: 4, text: 'Augmented, diminished, below', after: 'inversions',
			how: 'Name the interval shown, or play one from the marked key: **↑** above it, **↓** below it. Augmented is a half step wider than major or perfect, diminished a half step narrower than minor or perfect.',
		},
		{
			points: 5, text: 'Inversions and compound intervals', after: 'compound',
			how: 'Choose an interval’s inversion (the numbers add up to 9, the quality flips), or play a compound interval (wider than an octave: a 10th is an octave plus a 3rd) from the marked key.',
		},
	],
	drill: (rank, random) => DRILLS[rank - 1]!(random),
};

const EASY = ['m2', 'M2', 'm3', 'M3', 'P4', 'P5', 'P8'].map(iv);
const SIMPLE = ['m2', 'M2', 'm3', 'M3', 'P4', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8'].map(iv);
const ALTERED = ['A4', 'd5', 'A2', 'A5', 'd7', 'A6'].map(iv);
const COMPOUND = ['M9', 'm9', 'M10', 'm10', 'P11', 'P12'].map(iv);

const DRILLS: readonly ((random: Random) => Question[])[] = [
	(random) => rounds(random, EASY, ROUND_LENGTH, (i) => retry(() => playInterval(random.pick(STARTS), i))),
	(random) => rounds(random, SIMPLE, ROUND_LENGTH, (i) => retry(() => playInterval(random.pick(STARTS), i))),
	(random) => rounds(random, [...SIMPLE, iv('A4'), iv('d5')], ROUND_LENGTH, (i) => retry(() => nameInterval(random.pick(STARTS), i, random))),
	(random) =>
		rounds(random, [...ALTERED, ...SIMPLE.slice(0, 6)], ROUND_LENGTH, (i, k) =>
			retry(() => (k % 2 ? playInterval({ ...random.pick(STARTS), octave: 5 }, i, 'below') : nameInterval(random.pick(STARTS), i, random))),
		),
	(random) =>
		rounds(random, [...SIMPLE.slice(0, 10), ...COMPOUND], ROUND_LENGTH, (i) =>
			i.number > 8 ? retry(() => playInterval({ ...random.pick(STARTS), octave: 3 }, i)) : inversionQuestion(i, random),
		),
];
