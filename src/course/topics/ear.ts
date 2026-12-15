/** Topic 10: ear training — high and low, steps and leaps, intervals, triads, sevenths, scales by ear. */
import { CHORDS, chordKeys, type ChordType } from '../../music/chords';
import { intervalName, iv, semitones, type Interval } from '../../music/intervals';
import { pianoKeyName, spellKey } from '../../music/notes';
import { SCALES, scaleKeys, type ScaleType } from '../../music/scales';
import { choose, chooseInOrder, distractors, playKey, rounds, withArticle } from '../ask';
import { chordSound, melody, progression, ROUND_LENGTH, type Question } from '../quiz';
import type { Random } from '../random';
import type { TopicDef } from '../topic';

/** What each interval sounds like, with a well-known tune that starts with it where there is one */
const CHARACTER: Record<string, string> = {
	m2: 'very close and tense (the "Jaws" motif)',
	M2: 'a plain step (the start of a major scale)',
	m3: 'small and sad (the start of "Greensleeves")',
	M3: 'bright and sweet (the start of "When the Saints Go Marching In")',
	P4: 'open, like a call (the start of "Here Comes the Bride")',
	A4: 'restless, unstable: the tritone',
	P5: 'open and hollow (the start of "Twinkle, Twinkle, Little Star")',
	m6: 'wide and bittersweet',
	M6: 'wide and warm (the start of "My Bonnie Lies over the Ocean")',
	m7: 'wide, wanting to resolve',
	M7: 'almost an octave, sharp and tense',
	P8: 'the same note, higher',
};

const CHORD_CHARACTER: Partial<Record<ChordType, string>> = {
	maj: 'bright, stable',
	min: 'dark, sad',
	dim: 'tense, squeezed',
	aug: 'floating, unresolved',
	maj7: 'dreamy, soft',
	'7': 'bluesy, wants to move on',
	m7: 'mellow, soft minor',
	m7b5: 'dark and tense',
	dim7: 'very tense, dramatic',
};

const SCALE_CHARACTER: Partial<Record<ScaleType, string>> = {
	major: 'bright, the "do re mi" scale',
	'natural-minor': 'dark, with a whole step from 7 up to the tonic',
	'harmonic-minor': 'minor with an exotic step and a half near the top',
	dorian: 'minor, but with a brighter 6th',
	mixolydian: 'major, but with a lowered 7th: bluesy',
	lydian: 'major with a raised 4th: floating',
};

function hearInterval(i: Interval, low: number, options: readonly Interval[], random: Random): Question {
	const high = low + semitones(i);
	const right = intervalName(i);
	return choose('Which interval?', right, distractors(random, right, options.map(intervalName), 3), {
		sound: melody([low, high]),
		explain: `${withArticle(right).replace(/^a/, 'A')} (${semitones(i)} half step${semitones(i) === 1 ? '' : 's'}): ${CHARACTER[`${i.quality}${i.number}`] ?? ''}.`,
		range: [48, 83],
	}, random);
}

function hearChord(type: ChordType, root: number, options: readonly ChordType[], random: Random): Question {
	const keys = chordKeys({ root: spellKey(root), type })!;
	const right = CHORDS[type].name;
	return choose('Which chord?', right, distractors(random, right, options.map((t) => CHORDS[t].name), 3), {
		sound: chordSound(keys),
		explain: `${right}: ${CHORD_CHARACTER[type] ?? ''}.`,
	}, random);
}

function hearScale(type: ScaleType, tonic: number, options: readonly ScaleType[], random: Random): Question {
	const keys = scaleKeys(spellKey(tonic), type)!;
	const right = SCALES[type].name;
	return choose('Which scale?', right, distractors(random, right, options.map((t) => SCALES[t].name), 3), {
		sound: melody(keys),
		explain: `${right}: ${SCALE_CHARACTER[type] ?? ''}.`,
	}, random);
}

function higherLower(random: Random): Question {
	const a = 55 + random.int(18);
	let b = a;
	while (b === a) b = a - 7 + random.int(15);
	const right = b > a ? 'Higher' : 'Lower';
	return chooseInOrder('2nd note: higher or lower?', ['Lower', 'Higher'], right, {
		sound: melody([a, b]),
		explain: `It went ${b > a ? 'up' : 'down'} ${Math.abs(b - a)} half step${Math.abs(b - a) === 1 ? '' : 's'}.`,
		noPiano: true,
	});
}

function playBack(random: Random): Question {
	const key = 60 + random.int(12);
	return playKey('Find the note (C first)', spellKey(key), {
		sound: melody([60, key]),
		explain: `The note was ${pianoKeyName(key)}${key === 60 ? ' (the same C)' : `, ${key - 60} half step${key - 60 === 1 ? '' : 's'} above C`}.`,
		range: [60, 71],
	});
}

function stepOrLeap(random: Random): Question {
	const a = 57 + random.int(14);
	const size = random.pick([1, 2, 3, 4, 5, 7]);
	const b = a + (random.int(2) ? size : -size);
	const right = size === 1 ? 'Half step' : size === 2 ? 'Whole step' : 'Leap';
	return chooseInOrder('Step or leap?', ['Half step', 'Whole step', 'Leap'], right, {
		sound: melody([a, b]),
		explain: `${size} half step${size === 1 ? '' : 's'}: ${right.toLowerCase()}.`,
		noPiano: true,
	});
}

const ivs = (list: string) => list.split(' ').map(iv);
const SMALL = ivs('m2 M2 m3 M3 P5 P8');
const ALL = ivs('m2 M2 m3 M3 P4 A4 P5 m6 M6 m7 M7 P8');
const TRIADS: readonly ChordType[] = ['maj', 'min', 'dim', 'aug'];
const SEVENTHS: readonly ChordType[] = ['maj7', '7', 'm7', 'm7b5', 'dim7'];
const EAR_SCALES: readonly ScaleType[] = ['major', 'natural-minor', 'harmonic-minor', 'dorian', 'mixolydian', 'lydian'];

const lessonInterval = (s: string, options: string): Question => {
	const i = iv(s);
	const right = intervalName(i);
	return choose('Which interval?', right, ivs(options).map(intervalName).filter((x) => x !== right), {
		sound: melody([60, 60 + semitones(i)]),
		explain: `${withArticle(right).replace(/^a/, 'A')}: ${CHARACTER[s]}.`,
		range: [60, 83],
	});
};

export const EAR: TopicDef = {
	name: 'Ear training',
	tagline: 'Hear what you play: intervals, chords and scales by ear.',
	labels: 'c',
	lessons: [
		{
			id: 'high-low',
			title: 'High and low',
			summary: 'Which note is higher? Find it on the keys',
			pages: [
				{
					text: [
						'Keys to the **right** sound **higher**, keys to the left lower. Listen to two notes and decide which way the music went. Use **Hear it** to listen again as often as you like.',
					],
					sound: melody([60, 67]),
					range: [60, 83],
				},
				{ text: [], task: chooseInOrder('2nd note: higher or lower?', ['Lower', 'Higher'], 'Higher', { sound: melody([62, 69]), explain: 'It went up from D to A.', noPiano: true }) },
				{ text: [], task: chooseInOrder('2nd note: higher or lower?', ['Lower', 'Higher'], 'Lower', { sound: melody([67, 64]), explain: 'It went down from G to E.', noPiano: true }) },
				{ text: ['Now find a note by ear: try keys until one matches.'], task: playKey('Listen, then find the note on the piano (C is played first).', 'E4', { sound: melody([60, 64]), explain: 'It was E, four half steps above C.', range: [60, 71] }) },
			],
		},
		{
			id: 'steps-leaps',
			title: 'Steps and leaps',
			summary: 'Half step, whole step, or a jump',
			pages: [
				{
					text: ['Melodies move by **steps** (to the next note of the scale: a half or whole step) or by **leaps** (skipping notes). A half step sounds very close, almost rubbing; a whole step is a plain step.'],
					sound: melody([64, 65, 67]),
					range: [60, 83],
				},
				{ text: [], task: chooseInOrder('Step or leap?', ['Half step', 'Whole step', 'Leap'], 'Half step', { sound: melody([64, 65]), explain: 'E to F: a half step.', noPiano: true }) },
				{ text: [], task: chooseInOrder('Step or leap?', ['Half step', 'Whole step', 'Leap'], 'Leap', { sound: melody([60, 67]), explain: 'C to G: a leap of a 5th.', noPiano: true }) },
			],
		},
		{
			id: 'intervals',
			title: 'Intervals by ear',
			summary: 'Each interval has a character',
			pages: [
				{
					text: [
						'Each interval has its own sound. Many musicians remember them by the start of a tune: the **perfect 5th** of "Twinkle, Twinkle", the **perfect 4th** of "Here Comes the Bride", the **major 3rd** of "When the Saints", the **minor 3rd** of "Greensleeves", the **major 6th** of "My Bonnie".',
						'The **tritone** (6 half steps) sounds restless; the **minor 2nd** tense.',
					],
					sound: melody([60, 67]),
					range: [60, 83],
				},
				{ text: [], task: lessonInterval('P5', 'M3 P5 P8 M2') },
				{ text: [], task: lessonInterval('M3', 'm3 M3 P4 P5') },
				{ text: [], task: lessonInterval('P4', 'M2 P4 M6 P8') },
			],
		},
		{
			id: 'triads',
			title: 'Chord quality by ear',
			summary: 'Major bright, minor dark …',
			pages: [
				{
					text: ['Played together, **major** triads sound bright and stable, **minor** darker, **diminished** tense and squeezed, **augmented** floating. Listen: major, minor, diminished, augmented on C.'],
					sound: progression([60, 64, 67], [60, 63, 67], [60, 63, 66], [60, 64, 68]),
					range: [60, 83],
				},
				{ text: [], task: choose('Which chord?', 'minor', ['major', 'diminished', 'augmented'], { sound: chordSound([57, 60, 64]), explain: 'A minor (A C E): dark.' }) },
				{ text: [], task: choose('Which chord?', 'major', ['minor', 'diminished', 'augmented'], { sound: chordSound([65, 69, 72]), explain: 'F major (F A C): bright.' }) },
			],
		},
		{
			id: 'sevenths',
			title: 'Seventh chords by ear',
			summary: 'maj7 dreamy, 7 bluesy …',
			pages: [
				{
					text: ['**maj7** sounds dreamy, **dominant 7** bluesy and eager to move, **m7** mellow, **half-diminished** dark, **diminished 7** very tense. Listen to all five on C, in that order.'],
					sound: progression([60, 64, 67, 71], [60, 64, 67, 70], [60, 63, 67, 70], [60, 63, 66, 70], [60, 63, 66, 69]),
					range: [60, 83],
				},
				{ text: [], task: choose('Which chord?', 'dominant 7th', ['major 7th', 'minor 7th', 'diminished 7th'], { sound: chordSound([55, 59, 62, 65]), explain: 'G7 (G B D F): a dominant 7th.' }) },
			],
		},
		{
			id: 'scales',
			title: 'Scales and modes by ear',
			summary: 'Major, minor, Dorian …',
			pages: [
				{
					text: ['Listen for the 3rd (major or minor) first, then for the color: harmonic minor’s step and a half near the top, Dorian’s bright 6th, Mixolydian’s low 7th, Lydian’s high 4th.'],
					sound: melody(scaleKeys(spellKey(62), 'dorian')!),
					range: [60, 83],
				},
				{ text: [], task: choose('Which scale?', 'harmonic minor', ['natural minor', 'major', 'Dorian'], { sound: melody(scaleKeys(spellKey(57), 'harmonic-minor')!), explain: 'Minor, with the raised 7th: harmonic minor.' }) },
			],
		},
	],
	levels: [
		{
			points: 1, text: 'Higher or lower, find the note', after: 'high-low',
			how: 'Listen (Hear it plays it again): is the 2nd note higher or lower? Or find the note: C is played first, then the note; tap keys until one matches.',
		},
		{
			points: 2, text: 'Steps, leaps, small intervals', after: 'steps-leaps',
			how: 'Listen to two notes: choose whether they are a half step, a whole step or a leap, or name the small interval.',
		},
		{
			points: 3, text: 'All intervals', after: 'intervals',
			how: 'Listen to two notes, one after the other: choose the interval between them.',
		},
		{
			points: 4, text: 'Triad qualities', after: 'triads',
			how: 'Listen to a triad: choose its quality. Major sounds bright, minor dark, diminished tense, augmented unsettled.',
		},
		{
			points: 5, text: 'Seventh-chord qualities', after: 'sevenths',
			how: 'Listen to a seventh chord: choose its quality (major 7th, dominant 7th, minor 7th, half-diminished or diminished 7th).',
		},
		{
			points: 6, text: 'Scales and modes', after: 'scales',
			how: 'Listen to a scale: choose which one it is.',
		},
	],
	drill: (rank, random) => DRILLS[rank - 1]!(random),
};

const DRILLS: readonly ((random: Random) => Question[])[] = [
	(random) => Array.from({ length: ROUND_LENGTH }, (_, i) => (i % 2 ? playBack(random) : higherLower(random))),
	(random) => Array.from({ length: ROUND_LENGTH }, (_, i) => (i % 2 ? stepOrLeap(random) : hearInterval(random.pick(SMALL), 55 + random.int(12), SMALL, random))),
	(random) => rounds(random, ALL, ROUND_LENGTH, (i) => hearInterval(i, 52 + random.int(15), ALL, random)),
	(random) => rounds(random, TRIADS, ROUND_LENGTH, (t) => hearChord(t, 55 + random.int(12), TRIADS, random)),
	(random) => rounds(random, SEVENTHS, ROUND_LENGTH, (t) => hearChord(t, 53 + random.int(12), SEVENTHS, random)),
	(random) => rounds(random, EAR_SCALES, ROUND_LENGTH, (t) => hearScale(t, 57 + random.int(10), EAR_SCALES, random)),
];
