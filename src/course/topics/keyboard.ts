/** Topic 1: the keyboard — black-key groups, white-key names, octaves, half/whole steps, accidentals. */
import { below, above, iv } from '../../music/intervals';
import { isBlackKey, pianoKeyName, midiOf, n, noteName, spellKey, spellingName, note, type Letter, type Note } from '../../music/notes';
import { choose, pianoWindow, playKey, rounds, withArticle } from '../ask';
import { ROUND_LENGTH, type Question } from '../quiz';
import type { Random } from '../random';
import type { TopicDef } from '../topic';

const WHITE = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const BLACK_SHARP = ['C♯', 'D♯', 'F♯', 'G♯', 'A♯'];
const BLACK_FLAT = ['D♭', 'E♭', 'G♭', 'A♭', 'B♭'];

/** Where to find a white key from the black-key groups */
const LANDMARK: Record<string, string> = {
	C: 'C is the white key just left of a group of two black keys.',
	D: 'D sits between the two black keys of a pair.',
	E: 'E is just right of a group of two black keys.',
	F: 'F is the white key just left of a group of three black keys.',
	G: 'G is the first of the two white keys inside the group of three.',
	A: 'A is the second of the two white keys inside the group of three.',
	B: 'B is just right of a group of three black keys.',
};

function landmarkOf(letter: Letter): string {
	return LANDMARK['CDEFGAB'[letter]!]!;
}

/** How to find a sharp or flat: from its letter, one key right or left */
function accidentalWay(x: Note): string {
	if (x.acc === 0) return landmarkOf(x.letter);
	const letter = 'CDEFGAB'[x.letter]!;
	const dir = x.acc > 0 ? 'right' : 'left';
	const steps = Math.abs(x.acc) === 2 ? 'two keys' : 'the next key';
	const result = pianoKeyName(midiOf(x));
	return `${spellingName(x)}: start on ${letter}, go ${steps} to the ${dir} (black or white): ${result}.`;
}

const pianoC4 = { range: [60, 83] as const };

export const KEYBOARD: TopicDef = {
	name: 'The keyboard',
	tagline: 'Find and name every key: the black-key groups are your map.',
	labels: 'none',
	lessons: [
		{
			id: 'black-groups',
			title: 'Black-key groups',
			summary: 'The pattern that repeats along the keyboard',
			pages: [
				{
					text: [
						'Look at the black keys: they come in **groups of two and three**, again and again. Together with the white keys around them, that pattern of **12 keys (7 white, 5 black)** repeats from one end of the piano to the other.',
						'You never need to count keys from the edge: the groups are your map. Try a few keys: every one makes a sound.',
					],
					marks: [61, 63],
					range: [60, 83],
				},
				{
					text: ['The two marked keys are a group of two. Find a group of three.'],
					task: playKey('Play the lowest black key of a group of three.', 'F#4', {
						anyOctave: true,
						marks: [61, 63],
						explain: 'A group of three black keys: its lowest (leftmost) key is F♯, in every octave.',
						range: [60, 83],
					}),
				},
				{
					text: [],
					task: playKey('Play the higher black key of a group of two.', 'D#4', {
						anyOctave: true,
						explain: 'A group of two black keys: its higher (right) key is D♯, in every octave.',
						range: [60, 83],
					}),
				},
			],
		},
		{
			id: 'white-names',
			title: 'White-key names',
			summary: 'The musical alphabet: C D E F G A B',
			pages: [
				{
					text: [
						'The white keys are named with seven letters: **A B C D E F G**, then the same letters again.',
						'Find **C** first: it is the white key just **left of a group of two** black keys. From C, the white keys go C D E F G A B, then C again.',
					],
					marks: [60, 72],
					range: [60, 83],
				},
				{ text: ['Now you.'], task: playKey('Play a C.', 'C4', { anyOctave: true, explain: landmarkOf(0), ...pianoC4 }) },
				{
					text: ['**F** is the white key just **left of a group of three** black keys.'],
					task: playKey('Play an F.', 'F4', { anyOctave: true, explain: landmarkOf(3), ...pianoC4 }),
				},
				{ text: ['E is next to F, but there is no black key between them.'], task: playKey('Play an E.', 'E4', { anyOctave: true, explain: landmarkOf(2), ...pianoC4 }) },
				{ text: ['Inside the group of three black keys sit G and A.'], task: playKey('Play a G.', 'G4', { anyOctave: true, explain: landmarkOf(4), ...pianoC4 }) },
				{ text: ['The letters run up to G, then start again at A.'], task: playKey('Play an A.', 'A4', { anyOctave: true, explain: landmarkOf(5), ...pianoC4 }) },
				{ text: ['D sits between the two black keys.'], task: playKey('Play a D.', 'D4', { anyOctave: true, explain: landmarkOf(1), ...pianoC4 }) },
				{ text: ['And the last one.'], task: playKey('Play a B.', 'B4', { anyOctave: true, explain: landmarkOf(6), ...pianoC4 }) },
			],
		},
		{
			id: 'octaves',
			title: 'Octaves and middle C',
			summary: 'Same name, higher or lower: C4 is middle C',
			pages: [
				{
					text: [
						'From one C to the next is an **octave**: 12 keys. The two Cs sound alike, the upper one higher. Play the marked Cs.',
						'To tell octaves apart, each gets a number, starting at C: C4 D4 … B4, then C5. **Middle C is C4**, near the middle of a piano. The A above it, **A4**, is the note orchestras tune to (440 vibrations per second).',
						'(Some keyboards and music programs call middle C "C3". This app uses C4, the common standard.)',
					],
					marks: [60, 72],
					range: [48, 83],
					labels: 'c',
				},
				{ text: ['The numbers are shown under the Cs.'], task: playKey('Play middle C (C4).', 'C4', { explain: 'Middle C is C4: the C marked "C4".', range: [48, 83], labels: 'c' }) },
				{ text: [], task: playKey('Play C5.', 'C5', { explain: 'C5 is the C an octave above middle C.', range: [48, 83], labels: 'c' }) },
				{ text: ['A4 is in the same octave as C4: C4 D4 E4 F4 G4 A4.'], task: playKey('Play A4.', 'A4', { explain: 'A4 is the A above middle C (C4 … B4 make octave 4).', range: [48, 83], labels: 'c' }) },
				{ text: ['The octave below middle C is octave 3.'], task: playKey('Play G3.', 'G3', { explain: 'G3 is the G just below middle C.', range: [48, 83], labels: 'c' }) },
			],
		},
		{
			id: 'steps',
			title: 'Half steps and whole steps',
			summary: 'The smallest distances on the keyboard',
			pages: [
				{
					text: [
						'A **half step** (or semitone) is the distance from one key to the very next key, black or white. A **whole step** (whole tone) is two half steps: skip one key.',
						'Between **E and F** and between **B and C** there is no black key: those white keys are a half step apart. All other neighboring white keys are a whole step apart.',
					],
					marks: [64, 65, 71, 72],
					range: [60, 83],
				},
				{ text: [], task: playKey('Play a half step above E4.', 'F4', { explain: 'The very next key above E is F (white): E–F is a half step.', marks: [64], ...pianoC4 }) },
				{ text: [], task: playKey('Play a whole step above E4.', 'F#4', { explain: 'Two keys up from E: F, then F♯. E to F♯ is a whole step.', marks: [64], ...pianoC4 }) },
				{ text: [], task: playKey('Play a whole step below C5.', 'Bb4', { explain: 'Two keys down from C: B, then B♭ (the black key). C to B♭ is a whole step.', marks: [72], ...pianoC4 }) },
				{ text: [], task: playKey('Play a half step above B4.', 'C5', { explain: 'B and C have no black key between them: B–C is a half step.', marks: [71], ...pianoC4 }) },
			],
		},
		{
			id: 'accidentals',
			title: 'Sharps, flats and naturals',
			summary: '♯ raises, ♭ lowers, ♮ cancels; enharmonic names',
			pages: [
				{
					text: [
						'A **sharp (♯)** raises a note by a half step: **F♯** is the key just right of F. A **flat (♭)** lowers it by a half step: **B♭** is the key just left of B. A **natural (♮)** cancels a sharp or flat.',
						'So every black key has two names: the one between C and D is **C♯** and also **D♭**. Two names for one key are called **enharmonic**.',
					],
					marks: [61],
					range: [60, 83],
				},
				{ text: [], task: playKey('Play F♯.', 'F#4', { anyOctave: true, explain: accidentalWay(n('F#4')), ...pianoC4 }) },
				{ text: [], task: playKey('Play B♭.', 'Bb4', { anyOctave: true, explain: accidentalWay(n('Bb4')), ...pianoC4 }) },
				{
					text: [
						'White keys can be sharps and flats too: E has no black key above it, so **E♯ is F**, and **C♭ is B**. A **double sharp (𝄪)** raises by two half steps, a **double flat (𝄫)** lowers by two: F𝄪 is G.',
						'The octave number belongs to the letter: **B♯3** is the same key as C4, and **C♭4** the same as B3.',
					],
					task: playKey('Play E♯.', 'E#4', { anyOctave: true, explain: accidentalWay(n('E#4')), ...pianoC4 }),
				},
				{ text: [], task: playKey('Play C♭.', 'Cb5', { anyOctave: true, explain: accidentalWay(n('Cb5')), ...pianoC4 }) },
				{
					text: [],
					task: choose('Which name fits the marked key?', 'E♭', ['E', 'D', 'F♯'], { explain: 'The black key between D and E is D♯, or E♭.', marks: [63], ...pianoC4 }),
				},
			],
		},
	],
	levels: [
		{
			points: 1, text: 'White keys by name', after: 'white-names',
			how: 'Play the white key named, in any octave. C is just left of a group of two black keys; the letters run up to G, then start again at A.',
		},
		{
			points: 2, text: 'Sharps and flats too', after: 'accidentals',
			how: 'Play the key named, in any octave. A sharp (♯) is the key just right of its letter, a flat (♭) the key just left: a black key has two names (C♯ = D♭).',
		},
		{
			points: 3, text: 'Name the marked key', after: 'accidentals',
			how: 'A key is marked on the piano: choose its name. A black key has two names (C♯ = D♭): one of them is offered.',
		},
		{
			points: 4, text: 'Exact octaves (E♭3, B♯3 …)', after: 'accidentals',
			how: 'Play exactly the key named, in its octave: the number is the octave, and each octave starts at C (C4 is middle C; the Cs show their numbers). B♯3 is the same key as C4.',
		},
		{
			points: 5, text: 'Half and whole steps', after: 'steps',
			how: 'Start from the marked key: **½** means a half step (the very next key, black or white), **1** a whole step (two keys: skip one). **↑** up, **↓** down. Play where you land.',
		},
	],
	drill: (rank, random) => DRILLS[rank - 1]!(random),
};

const DRILLS: readonly ((random: Random) => Question[])[] = [
	(random) =>
		rounds(random, WHITE, ROUND_LENGTH, (name) => {
			const x = n(`${name}4`);
			return playKey(name, x, { anyOctave: true, explain: landmarkOf(x.letter), ...pianoC4 });
		}),
	(random) =>
		rounds(random, [...WHITE, ...BLACK_SHARP, ...BLACK_FLAT], ROUND_LENGTH, (name) => {
			const x = n(`${name}4`);
			return playKey(name, x, { anyOctave: true, explain: accidentalWay(x), ...pianoC4 });
		}),
	(random) =>
		rounds(random, Array.from({ length: 12 }, (_, i) => 60 + i), ROUND_LENGTH, (key) => {
			const right = isBlackKey(key) ? spellingName(spellKey(key, random.pick(['sharp', 'flat'] as const))) : spellingName(spellKey(key));
			// wrong ones: never another name of the same key
			const others = [...WHITE, ...BLACK_SHARP, ...BLACK_FLAT].filter((x) => midiOf(n(`${x}4`)) % 12 !== key % 12);
			const shown = random.pick([key, key + 12]);
			return choose('Which name?', right, random.shuffle(others).slice(0, 3), { explain: `This key is ${pianoKeyName(key)}.`, marks: [shown], ...pianoC4 }, random);
		}),
	(random) => {
		const names = [...WHITE, ...BLACK_SHARP, ...BLACK_FLAT, 'E♯', 'B♯', 'C♭', 'F♭'];
		return rounds(random, names, ROUND_LENGTH, (name) => {
			const octave = 2 + random.int(4);
			const x = n(`${name}${octave}`);
			const key = midiOf(x);
			const crossing = x.letter === 6 && x.acc > 0 ? ` (${noteName(x)} is the same key as C${octave + 1}.)` : x.letter === 0 && x.acc < 0 ? ` (${noteName(x)} is the same key as B${octave - 1}.)` : '';
			return playKey(noteName(x), x, { explain: `${accidentalWay(x)} Octave ${octave} starts at C${octave} (the Cs show their numbers).${crossing}`, range: pianoWindow(random, key), labels: 'c' });
		});
	},
	(random) =>
		rounds(random, [0, 1, 2, 3], ROUND_LENGTH, (kind) => {
			const up = kind < 2;
			const whole = kind % 2 === 1;
			const start = 62 + random.int(17);
			const startNote = spellKey(start, random.pick(['sharp', 'flat'] as const));
			const interval = iv(whole ? 'M2' : 'm2');
			const target = (up ? above : below)(startNote, interval) ?? note(0, 0, 4);
			const size = whole ? 'whole step' : 'half step';
			const how = whole ? 'two keys (skip one), black or white' : 'the very next key, black or white';
			return playKey(`${spellingName(startNote)} ${whole ? '1' : '½'} ${up ? '↑' : '↓'}`, target, {
				explain: `${withArticle(size).replace(/^a/, 'A')} is ${how}: from ${pianoKeyName(start)} ${up ? 'up' : 'down'} to ${pianoKeyName(midiOf(target))}.`,
				marks: [start],
				range: [60, 83],
			});
		}),
];
