/** Topic 5: keys — key signatures, the order of sharps and flats, the circle of fifths, relative and parallel keys. */
import { allKeys, dominantKey, keyName, keyWithSignature, parallelKey, relativeKey, signatureLetters, signatureOf, signatureText, subdominantKey, tonicNote, type Key, type KeyMode } from '../../music/keys';
import { midiOf, spellingName } from '../../music/notes';
import { scaleNotes } from '../../music/scales';
import { choose, distractors, rounds } from '../ask';
import { ROUND_LENGTH, type Question } from '../quiz';
import type { Random } from '../random';
import type { TopicDef } from '../topic';

const ALL_TEXTS = Array.from({ length: 15 }, (_, i) => signatureText(i - 7));

function letters(signature: number): string {
	return signatureLetters(signature).map((s) => spellingName(s)).join(' ');
}

function signatureExplain(key: Key): string {
	const s = signatureOf(key);
	if (s === 0) return `${keyName(key)} has no sharps or flats.`;
	return `${keyName(key)} has ${signatureText(s)}: ${letters(s)}.`;
}

function countQuestion(key: Key, random: Random): Question {
	const right = signatureText(signatureOf(key));
	const near = ALL_TEXTS.filter((t) => t !== right);
	return choose(`${keyName(key)}: key signature?`, right, distractors(random, right, near, 3), { explain: signatureExplain(key), noPiano: true }, random);
}

function nameQuestion(key: Key, random: Random): Question {
	const right = keyName(key);
	const others = allKeys(key.mode).map(keyName);
	// (the relative key is a fair trap only when asking for a mode the question names)
	return choose(`Which ${key.mode} key?`, right, distractors(random, right, others, 3), {
		staff: { clef: random.pick(['treble', 'bass'] as const), key: signatureOf(key) },
		explain: `${signatureText(signatureOf(key))}${signatureOf(key) ? ` (${letters(signatureOf(key))})` : ''}: ${right}.${tipFor(key)}`,
		noPiano: true,
	}, random);
}

function tipFor(key: Key): string {
	const s = signatureOf(key);
	if (key.mode === 'minor') return ` Its relative major is ${keyName(relativeKey(key))}; the minor key is three half steps below.`;
	if (s > 0) return ' The last sharp is the leading note: the key is a half step above it.';
	if (s < -1) return ' The second-to-last flat names the key.';
	return '';
}

function relationQuestion(key: Key, random: Random): Question {
	const kinds = [
		['relative', relativeKey, 'shares its key signature'],
		['parallel', parallelKey, 'shares its tonic'],
		['dominant', dominantKey, 'is a 5th up (one more sharp, or one flat fewer)'],
		['subdominant', subdominantKey, 'is a 5th down (one more flat, or one sharp fewer)'],
	] as const;
	const fits = kinds.filter(([kind]) => !((kind === 'dominant' && signatureOf(key) >= 7) || (kind === 'subdominant' && signatureOf(key) <= -7)));
	const [kind, fn, why] = random.pick(fits);
	const answer = fn(key);
	if (kind === 'parallel' && Math.abs(signatureOf(answer)) > 7) return countQuestion(key, random);
	const right = keyName(answer);
	const others = [...allKeys('major'), ...allKeys('minor')].map(keyName);
	return choose(`${keyName(key)}: ${kind} ${kind === 'relative' || kind === 'parallel' ? (key.mode === 'major' ? 'minor' : 'major') : 'key'}?`, right, distractors(random, right, [...others.filter((o) => o.split(' ')[0] === right.split(' ')[0]), ...others], 3), {
		explain: `The ${kind} key ${why}: ${right}.`,
		noPiano: true,
	}, random);
}

const major = (s: number) => keyWithSignature(s, 'major');
const range = (low: number, high: number, mode: KeyMode) => Array.from({ length: high - low + 1 }, (_, i) => keyWithSignature(low + i, mode));

export const KEYS: TopicDef = {
	name: 'Keys',
	tagline: 'Key signatures, the circle of fifths, relative and parallel keys.',
	labels: 'c',
	lessons: [
		{
			id: 'signatures',
			title: 'Key signatures',
			summary: 'A scale’s sharps or flats, written once',
			pages: [
				{
					text: [
						'Music in G major uses F♯ all the time. Instead of writing ♯ before every F, the sharp is written once at the start of each staff: the **key signature**. It applies to **every F in every octave**.',
						'Each sharp and flat has its fixed line or space on each clef. G major: one sharp, F♯ (on the top line of the treble staff). F major: one flat, B♭ (on the middle line).',
					],
					staff: { clef: 'treble', key: 1 },
					noPiano: true,
				},
				{ text: [], task: countQuestionFixed(major(-1)) },
				{ text: [], task: countQuestionFixed(major(2)) },
			],
		},
		{
			id: 'order',
			title: 'The order of sharps and flats',
			summary: 'F C G D A E B — and backwards',
			pages: [
				{
					text: [
						'Sharps always come in the same order: **F C G D A E B** ("Father Charles Goes Down And Ends Battle"). Flats are the reverse: **B E A D G C F**.',
						'Tricks: with sharps, the **last sharp is the leading note**: the key is a half step above it (last sharp C♯ → D major). With flats, the **second-to-last flat names the key** (B♭ E♭ A♭ → E♭ major). F major (one flat) and C major (none) you just remember.',
					],
					staff: { clef: 'treble', key: 4 },
					noPiano: true,
				},
				{ text: [], task: nameQuestionFixed(major(4), ['E major', 'B major', 'A major']) },
				{ text: [], task: nameQuestionFixed(major(-3), ['E♭ major', 'A♭ major', 'B♭ major']) },
			],
		},
		{
			id: 'circle',
			title: 'The circle of fifths',
			summary: 'One more sharp a 5th up, one more flat a 5th down',
			pages: [
				{
					text: [
						'A **fifth** is five letters up (C D E F **G**), seven half steps. Each major key a 5th above the last has **one more sharp**: C G D A E B F♯ C♯ (0 to 7 sharps).',
						'Going down by fifths adds **flats**: C F B♭ E♭ A♭ D♭ G♭ C♭ (0 to 7 flats). Arranged in a circle, the two sides meet at the bottom, where three pairs of keys sound the same: B = C♭, F♯ = G♭, C♯ = D♭.',
					],
					marks: [60, 67, 74],
					range: [60, 83],
				},
				{ text: [], task: choose('Which key has one more sharp than A major?', 'E major', ['D major', 'B major', 'F♯ major'], { explain: 'A 5th above A is E: E major has 4 sharps, A major 3.', noPiano: true }) },
				{ text: [], task: choose('Which key has one more flat than E♭ major?', 'A♭ major', ['B♭ major', 'D♭ major', 'G♭ major'], { explain: 'A 5th below E♭ is A♭: A♭ major has 4 flats, E♭ major 3.', noPiano: true }) },
			],
		},
		{
			id: 'relative-parallel',
			title: 'Relative and parallel minor',
			summary: 'Same signature, or same tonic',
			pages: [
				{
					text: [
						'Every key signature serves two keys: a major key and its **relative minor**, whose tonic is **three half steps lower** (the major scale’s 6th degree). C major / A minor, G major / E minor, F major / D minor.',
						'The **parallel minor** shares the tonic instead: C major and C minor. C minor has three more flats (E♭ B♭ A♭), or for sharp keys three fewer sharps: G major has one sharp, G minor two flats.',
					],
					marks: [60, 69],
					range: [57, 83],
				},
				{ text: [], task: choose('What is the relative minor of G major?', 'E minor', ['G minor', 'D minor', 'B minor'], { explain: 'Three half steps below G is E: E minor, also one sharp.', noPiano: true }) },
				{ text: [], task: choose('What is the key signature of C minor?', '3 flats', ['no sharps or flats', '3 sharps', '2 flats'], { explain: 'C minor is the relative of E♭ major: B♭ E♭ A♭.', noPiano: true }) },
			],
		},
		{
			id: 'finding',
			title: 'Finding the key',
			summary: 'Two candidates: the music decides',
			pages: [
				{
					text: [
						'A key signature gives **two candidates**: the major key and its relative minor. One sharp: G major or E minor.',
						'To decide, look at where the music comes to rest (usually its last note and chord), and for the minor key’s **raised 7th**: a D♯ appearing in music with one sharp points to E minor (its leading note).',
					],
					staff: { clef: 'treble', key: 1, notes: [['E4'], ['G4'], ['D#5'], ['E5']] },
					range: [60, 83],
				},
				{
					text: [],
					task: choose('A piece has no sharps or flats, often uses G♯, and ends on A. Which key is it in?', 'A minor', ['C major', 'G major', 'A major'], { explain: 'No signature: C major or A minor. G♯ is A minor’s raised 7th, and it ends on A.', noPiano: true }),
				},
			],
		},
	],
	levels: [
		{
			points: 1, text: 'Signatures of major keys', after: 'signatures',
			how: '**G♭ major: key signature?**: choose how many sharps or flats the key has.',
		},
		{
			points: 2, text: 'Name the major key', after: 'order',
			how: 'A key signature is shown on the staff: choose the major key it belongs to.',
		},
		{
			points: 3, text: 'Minor keys too', after: 'relative-parallel',
			how: 'Choose a key’s signature, or the key a shown signature belongs to: major or minor (a minor key shares its signature with the major key three half steps above).',
		},
		{
			points: 4, text: 'Relative, parallel, neighbors', after: 'relative-parallel',
			how: 'Choose a related key. **Relative**: same signature, other mode (C major ↔ A minor). **Parallel**: same tonic, other mode (C major ↔ C minor). **Dominant**: a 5th up; **subdominant**: a 5th down.',
		},
	],
	drill: (rank, random) => DRILLS[rank - 1]!(random),
};

function countQuestionFixed(key: Key): Question {
	const right = signatureText(signatureOf(key));
	const wrong = ALL_TEXTS.filter((t) => t !== right).slice(5, 8);
	return choose(`What is the key signature of ${keyName(key)}?`, right, wrong, { explain: signatureExplain(key), marks: scaleNotes(tonicNote(key, 4), 'major')!.slice(0, 7).map(midiOf) });
}

function nameQuestionFixed(key: Key, options: readonly string[]): Question {
	return choose('Which major key has this key signature?', keyName(key), options, { staff: { clef: 'treble', key: signatureOf(key) }, explain: `${letters(signatureOf(key))}: ${keyName(key)}.${tipFor(key)}`, noPiano: true });
}

const DRILLS: readonly ((random: Random) => Question[])[] = [
	(random) => rounds(random, range(-7, 7, 'major'), ROUND_LENGTH, (k) => countQuestion(k, random)),
	(random) => rounds(random, range(-7, 7, 'major'), ROUND_LENGTH, (k) => nameQuestion(k, random)),
	(random) => rounds(random, range(-7, 7, 'minor'), ROUND_LENGTH, (k, i) => (i % 2 ? nameQuestion(k, random) : countQuestion(k, random))),
	(random) => rounds(random, [...range(-6, 6, 'major'), ...range(-4, 4, 'minor')], ROUND_LENGTH, (k) => relationQuestion(k, random)),
];
