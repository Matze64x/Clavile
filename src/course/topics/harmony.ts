/** Topic 8: harmony — chords of a key, function, sevenths, figures, cadences, progressions, non-chord tones, chromatic chords. */
import { chordNotes, chordSymbol, invertedNotes, type Chord } from '../../music/chords';
import {
	BORROWED,
	borrowedChord,
	CADENCE_NAMES,
	cadenceOf,
	diatonicChord,
	degreeRoot,
	diatonicNumeral,
	functionOf,
	italianSixth,
	neapolitan,
	secondaryDominant,
	secondaryNumeral,
	tonicizable,
	type Cadence,
	type Degree,
} from '../../music/harmony';
import { keyName, keyWithSignature, signatureOf, type Key } from '../../music/keys';
import { midiOf, noteName, spellingName } from '../../music/notes';
import { choose, chooseInOrder, distractors, playChord, retry, rounds, spelled, withArticle } from '../ask';
import { chordSound, melody, progression, ROUND_LENGTH, type Question } from '../quiz';
import type { Random } from '../random';
import type { TopicDef } from '../topic';

const DEGREES: readonly Degree[] = [1, 2, 3, 4, 5, 6, 7];
const C_MAJOR = keyWithSignature(0, 'major');
const A_MINOR = keyWithSignature(0, 'minor');

const symbolOf = (c: Chord) => chordSymbol(c.root, c.type);

/** Chords whose notes all have at most one sharp or flat (playable questions with plain names) */
function plain(c: Chord): boolean {
	return chordNotes(c)?.every((x) => Math.abs(x.acc) <= 1) ?? false;
}

/** Play the chord on a degree of a key */
function playDegree(key: Key, degree: Degree, seventh = false): Question {
	const chord = diatonicChord(key, degree, seventh, 4);
	const numeral = diatonicNumeral(key, degree, seventh);
	const notes = chordNotes(chord)!;
	return playChord(`${keyName(key)}: ${numeral}`, notes, {
		explain: `${numeral} is built on degree ${degree} of ${keyName(key)} (${spellingName(chord.root)}), using the key's notes${key.mode === 'minor' && (degree === 5 || degree === 7) ? ' with the raised 7th' : ''}: ${symbolOf(chord)} = ${spelled(notes)}.`,
	});
}

/** Which numeral is this chord in a key? */
function nameDegree(key: Key, degree: Degree, random: Random): Question {
	const chord = diatonicChord(key, degree, false, 4);
	const notes = chordNotes(chord)!;
	const right = diatonicNumeral(key, degree);
	const wrong = DEGREES.filter((d) => d !== degree).map((d) => diatonicNumeral(key, d));
	return choose(`${keyName(key)}: which chord?`, right, distractors(random, right, wrong, 3), {
		staff: { clef: 'treble', key: signatureOf(key), notes: [notes.map((x) => noteName(x, 'ascii'))] },
		marks: notes.map(midiOf),
		sound: chordSound(notes.map(midiOf)),
		explain: `${symbolOf(chord)}: its root ${spellingName(chord.root)} is degree ${degree} of ${keyName(key)}, so it is ${right}.`,
	}, random);
}

const CADENCES: readonly [Degree, Degree][] = [
	[5, 1],
	[4, 1],
	[2, 5],
	[1, 5],
	[5, 6],
];

const CADENCES_SHORT: readonly Cadence[] = ['authentic', 'plagal', 'half', 'deceptive'];

/**
 * Hear two chords at a phrase end, named by their symbols (not numerals: finding the numerals is
 * the task): which cadence? Options shuffled with a `random` (drills), in order without (lessons).
 */
function cadenceQuestion(key: Key, [from, to]: readonly [Degree, Degree], random?: Random): Question {
	const cadence = cadenceOf(from, to)!;
	const [first, second] = [diatonicChord(key, from, false, 3), diatonicChord(key, to, false, 3)];
	const right = cadence;
	const extra = { sound: progression(chordNotes(first)!.map(midiOf), chordNotes(second)!.map(midiOf)), range: [48, 71] as const, explain: `${symbolOf(first)} → ${symbolOf(second)} is ${diatonicNumeral(key, from)} → ${diatonicNumeral(key, to)} in ${keyName(key)}: ${withArticle(CADENCE_NAMES[cadence])} cadence.` };
	const prompt = `${keyName(key)}, ending ${symbolOf(first)} → ${symbolOf(second)}: which cadence?`;
	return random ? choose(prompt, right, distractors(random, right, CADENCES_SHORT, 3), extra, random) : chooseInOrder(prompt, CADENCES_SHORT, right, extra);
}

function playSecondary(key: Key, target: Degree, seventh: boolean): Question | null {
	const chord = secondaryDominant(key, target, seventh, 4);
	if (!plain(chord)) return null;
	const notes = chordNotes(chord)!;
	const numeral = secondaryNumeral(key, target, seventh);
	return playChord(`${keyName(key)}: ${numeral}`, notes, {
		explain: `${numeral} is the dominant${seventh ? ' 7th' : ''} of ${numeral.split('/')[1]}: a perfect 5th above its root: ${symbolOf(chord)} = ${spelled(notes)}.`,
	});
}

function playBorrowed(key: Key, index: number): Question | null {
	const b = BORROWED[index]!;
	const chord = borrowedChord(key, b, 4);
	if (!plain(chord)) return null;
	const notes = chordNotes(chord)!;
	return playChord(`${keyName(key)}: ${b.numeral} (from ${keyName({ tonic: key.tonic, mode: 'minor' })})`, notes, {
		explain: `${b.numeral} comes from the parallel minor: ${symbolOf(chord)} = ${spelled(notes)}.`,
	});
}

const MAJORS = [0, 1, -1, 2, -2, 3, -3].map((s) => keyWithSignature(s, 'major'));
const MINORS = [0, 1, -1, 2, -2].map((s) => keyWithSignature(s, 'minor'));

const FUNCTIONS = ['tonic', 'predominant', 'dominant'] as const;

/** Which function does a degree's chord have? (not iii: weak and ambiguous) */
function functionQuestion(key: Key, degree: Degree, random: Random): Question {
	const numeral = diatonicNumeral(key, degree);
	const right = functionOf(degree)!;
	const why = right === 'tonic' ? 'it is home, at rest' : right === 'dominant' ? 'it holds the leading note, which pulls to the tonic' : 'it leads away from the tonic, toward the dominant';
	return choose(`${keyName(key)}: function of ${numeral} (${symbolOf(diatonicChord(key, degree))})?`, right, FUNCTIONS.filter((f) => f !== right), { explain: `${numeral} is ${withArticle(right)}: ${why}.`, noPiano: true }, random);
}

/** Which chord has this function? (one right answer among numerals of other functions) */
function chordOfFunction(key: Key, wanted: (typeof FUNCTIONS)[number], random: Random): Question {
	const of = (f: string) => DEGREES.filter((d) => functionOf(d) === f).map((d) => diatonicNumeral(key, d));
	const right = random.pick(of(wanted));
	const wrong = FUNCTIONS.filter((f) => f !== wanted).flatMap(of);
	return choose(`${keyName(key)}: which is ${wanted}?`, right, distractors(random, right, wrong, 3), { explain: `${of(wanted).join(' and ')}: ${wanted}. ${FUNCTIONS.filter((f) => f !== wanted).map((f) => `${of(f).join(', ')}: ${f}`).join('; ')}.`, noPiano: true }, random);
}

const TRIAD_FIGURES = ['', '6', '6/4'] as const;
const SEVENTH_FIGURES = ['7', '6/5', '4/3', '4/2'] as const;
const BASS_NAMES = ['root', '3rd', '5th', '7th'] as const;

/** Play a chord of the key in an inversion, named by its figure (I6, V6/5 …) */
function playFigure(key: Key, degree: Degree, inversion: number, seventh: boolean): Question | null {
	const chord = diatonicChord(key, degree, seventh, 3);
	const notes = invertedNotes(chord, inversion);
	if (!notes || !plain(chord)) return null;
	const numeral = diatonicNumeral(key, degree, seventh);
	const figured = seventh ? numeral.replace(/7$/, SEVENTH_FIGURES[inversion]!) : numeral + TRIAD_FIGURES[inversion]!;
	return playChord(`${keyName(key)}: ${figured}`, notes, {
		bass: true,
		explain: `${figured}: ${numeral} (${symbolOf(chord)}) with its ${BASS_NAMES[inversion]} in the bass: ${spelled(notes)}.`,
	});
}

/** Name the figure of V7 with a given note in the bass */
function nameFigure(inversion: number, random: Random): Question {
	const right = `V${SEVENTH_FIGURES[inversion]}`;
	return choose(`V7, ${BASS_NAMES[inversion]} in the bass?`, right, SEVENTH_FIGURES.filter((_, i) => i !== inversion).map((f) => `V${f}`), {
		explain: `${['Root position', 'First inversion', 'Second inversion', 'Third inversion'][inversion]}: ${right}.`,
		noPiano: true,
	}, random);
}

/** The key's scale tones upward from its tonic in octave 4: 0 = tonic, 7 = the tonic an octave up */
function scaleTone(key: Key, index: number) {
	return degreeRoot(key, ((index % 7) + 1) as Degree, 4 + Math.floor(index / 7));
}

const TONES = ['a passing note', 'a neighbor note', 'an appoggiatura', 'a suspension'] as const;

/** A chord's tones as indices of `scaleTone` (root, 3rd, 5th, and an octave up) */
const toneIndices = (degree: Degree) => [0, 2, 4, 7, 9, 11].map((t) => t + degree - 1);

/** A three-note tune over chords of a major key: what is its middle note? */
function nonChordTone(key: Key, kind: (typeof TONES)[number], random: Random): Question | null {
	const degree = random.pick([1, 4, 5] as Degree[]);
	const chord = diatonicChord(key, degree);
	const tones = toneIndices(degree);
	const isTone = (t: number) => tones.includes(t) || tones.includes(t - 7) || tones.includes(t + 7);
	let tune: number[];
	let explain: string;
	let over = symbolOf(chord);
	if (kind === 'a passing note') {
		// between chord notes a 3rd apart (root–3rd, 3rd–5th)
		const from = random.pick(tones.filter((t) => isTone(t + 2) && t + 2 <= 11));
		tune = random.int(2) === 0 ? [from, from + 1, from + 2] : [from + 2, from + 1, from];
		explain = 'It steps from one chord note to the next, in one direction: a passing note.';
	} else if (kind === 'a neighbor note') {
		const tone = random.pick(tones.filter((t) => t >= 1 && t <= 10));
		const step = random.pick([1, -1]);
		tune = [tone, tone + step, tone];
		explain = `It steps ${step > 0 ? 'up' : 'down'} from a chord note and back: a neighbor note.`;
	} else if (kind === 'an appoggiatura') {
		// leapt to from the chord note below, then a step down to the next chord note
		const tone = random.pick(tones.filter((t) => t > tones[0]! && t <= 10));
		const from = Math.max(...tones.filter((t) => t < tone));
		tune = [from, tone + 1, tone];
		explain = 'It is reached by a leap, clashes on the beat, then steps down to a chord note: an appoggiatura.';
	} else {
		// held from a chord before, where it was a chord note, then a step down to a chord note
		const options = ([1, 4, 5] as Degree[]).filter((b) => b !== degree).flatMap((b) => tones.filter((t) => t <= 10 && !isTone(t + 1) && toneIndices(b).some((u) => (u - t - 1) % 7 === 0)).map((t) => ({ b, t })));
		if (!options.length) return null;
		const { b, t } = random.pick(options);
		const before = diatonicChord(key, b);
		over = `${symbolOf(before)} → ${symbolOf(chord)}`;
		tune = [t + 1, t + 1, t];
		explain = `It was a note of ${symbolOf(before)}, is held into ${symbolOf(chord)}, where it clashes, then falls a step: a suspension.`;
	}
	const notes = tune.map((t) => scaleTone(key, t));
	const prompt =
		kind === 'a suspension'
			? `${keyName(key)}, ${over}: ${spellingName(notes[0]!)} held into the 2nd chord, then ${spellingName(notes[2]!)}. The held ${spellingName(notes[1]!)}?`
			: `${keyName(key)}, over ${over}: ${spelled(notes)}. The ${spellingName(notes[1]!)}?`;
	return choose(prompt, kind, TONES.filter((x) => x !== kind), {
		staff: { clef: 'treble', key: signatureOf(key), notes: notes.map((x) => [noteName(x, 'ascii')]) },
		sound: melody(notes.map(midiOf)),
		explain,
		noPiano: true,
	}, random);
}

/** Play the Neapolitan (first inversion) or the Italian sixth of a key */
function playChromatic(key: Key, italian: boolean): Question | null {
	if (italian) {
		const notes = italianSixth(key, 3);
		if (notes.some((x) => Math.abs(x.acc) > 1)) return null;
		return playChord(`${keyName(key)}: It+6`, notes, {
			bass: true,
			explain: `♭6 in the bass, the tonic, and ♯4: ${spelled(notes)}. ${spellingName(notes[0]!)} and ${spellingName(notes[2]!)} (an augmented 6th) move out to the dominant's octave.`,
		});
	}
	const chord = neapolitan(key, 4);
	const notes = invertedNotes(chord, 1);
	if (!notes || !plain(chord)) return null;
	return playChord(`${keyName(key)}: ♭II6 (Neapolitan)`, notes, {
		bass: true,
		explain: `A major chord on the lowered 2nd degree, ${symbolOf(chord)}, with its 3rd in the bass: ${spelled(notes)}.`,
	});
}


const vChord = invertedNotes(diatonicChord(C_MAJOR, 5, true, 3), 0)!;

export const HARMONY: TopicDef = {
	name: 'Harmony',
	tagline: 'How chords work in a key: numerals, function, cadences.',
	labels: 'c',
	lessons: [
		{
			id: 'major-chords',
			title: 'Chords of a major key',
			summary: 'I ii iii IV V vi vii°',
			pages: [
				{
					text: [
						'Build a triad on every degree of a major scale, using only the scale’s notes. The chords are numbered with **roman numerals**: **upper case** for major, **lower case** for minor, **°** for diminished.',
						'In every major key: **I ii iii IV V vi vii°**. In C major: C, Dm, Em, F, G, Am, B°.',
					],
					marks: [60, 64, 67],
					range: [60, 83],
				},
				{ text: [], task: playDegree(C_MAJOR, 4) },
				{ text: [], task: playDegree(C_MAJOR, 6) },
				{ text: [], task: playDegree(keyWithSignature(1, 'major'), 5) },
			],
		},
		{
			id: 'minor-chords',
			title: 'Chords of a minor key',
			summary: 'i ii° III iv V VI vii°',
			pages: [
				{
					text: [
						'From natural minor the chords are i ii° III iv v VI VII. But music in minor usually **raises the 7th** for the chords that lead home: the dominant becomes **major V** and the 7th-degree chord **vii°**.',
						'So: **i ii° III iv V VI vii°**. In A minor: Am, B°, C, Dm, **E**, F, **G♯°**. The natural **VII** (G) is used too, as a chord on the subtonic.',
					],
					marks: [64, 68, 71],
					range: [60, 83],
				},
				{ text: [], task: playDegree(A_MINOR, 5) },
				{ text: [], task: playDegree(A_MINOR, 4) },
			],
		},
		{
			id: 'function',
			title: 'Function',
			summary: 'Tonic, predominant, dominant',
			pages: [
				{
					text: [
						'Chords have roles. **Tonic** (I) is home, at rest. **Predominant** chords (IV, ii, often vi) move away from home. **Dominant** chords (V, vii°) pull back home, because they contain the **leading note**, which wants to rise to the tonic.',
						'The usual journey is **tonic → predominant → dominant → tonic**: I–IV–V–I, I–ii–V–I. vi can also stand in for I after V (a surprise, see cadences); iii is weak and ambiguous.',
					],
					sound: progression([60, 64, 67], [60, 65, 69], [59, 62, 67], [60, 64, 67]),
					range: [60, 83],
				},
				{ text: [], task: choose('Which chord has dominant function?', 'V', ['IV', 'ii', 'vi'], { explain: 'V holds the leading note (B in C major), which pulls to the tonic.', noPiano: true }) },
				{ text: [], task: choose('Which chord is a predominant?', 'ii', ['I', 'V', 'vii°'], { explain: 'ii (like IV) leads away from the tonic toward V.', noPiano: true }) },
			],
		},
		{
			id: 'seventh-chords',
			title: 'Seventh chords in a key',
			summary: 'V7 and its tritone',
			pages: [
				{
					text: [
						'Add the key’s 7th above each triad: in major **Imaj7 ii7 iii7 IVmaj7 V7 vi7 viiø7**; in minor **i7 iiø7 IIImaj7 iv7 V7 VImaj7 vii°7**. (Jazz and pop write Imaj7; classical analysis writes I7 for any seventh on I. This app uses Imaj7.)',
						'The **V7** (G B D F in C) holds a **tritone**, B–F: the leading note and the 4th degree. It resolves by step: B **rises** to C, F **falls** to E. Seen as a diminished 5th (B up to F) they move inward; as an augmented 4th (F up to B), outward.',
					],
					marks: vChord.map(midiOf),
					sound: progression(vChord.map(midiOf), [48, 64, 67, 72]),
					range: [48, 71],
				},
				{ text: [], task: playDegree(C_MAJOR, 5, true) },
				{ text: [], task: playDegree(C_MAJOR, 2, true) },
				{ text: [], task: playDegree(A_MINOR, 7, true) },
			],
		},
		{
			id: 'figures',
			title: 'Inversion figures',
			summary: 'I6, I6/4, V6/5, V4/3, V4/2',
			pages: [
				{
					text: [
						'Classical analysis shows a chord’s bass with small numbers (from figured bass: intervals above the bass). Triads: **I** root position, **I6** first inversion, **I6/4** second inversion.',
						'Seventh chords: **V7** root position, **V6/5** first inversion, **V4/3** second, **V4/2** third (the 7th in the bass). The **cadential 6/4** (I6/4 right before V) is really a decorated V.',
					],
					staff: { clef: 'bass', notes: [['E3', 'G3', 'C4'], ['G3', 'C4', 'E4']] },
					range: [48, 71],
				},
				{ text: [], task: playChord('Play I6 in C major (C major, 3rd in the bass).', invertedNotes(diatonicChord(C_MAJOR, 1, false, 4), 1)!, { bass: true, explain: '6: first inversion: E in the bass, then G and C.' }) },
				{ text: [], task: choose('V7 with its 7th in the bass is written …', 'V4/2', ['V6/5', 'V4/3', 'V6/4'], { explain: 'Third inversion: the figures 4/2 (or just 2).', noPiano: true }) },
			],
		},
		{
			id: 'cadences',
			title: 'Cadences',
			summary: 'Authentic, plagal, half, deceptive',
			pages: [
				{
					text: [
						'A **cadence** ends a phrase. **Authentic**: V–I, the strongest (a **perfect** authentic cadence has both chords in root position and the tune ending on the tonic; otherwise it is **imperfect**). **Plagal**: IV–I, the "amen". **Half**: a phrase ending on V, like a comma. **Deceptive**: V–vi (V–VI in minor), a surprise.',
						'(British names: perfect = V–I, imperfect = ending on V, interrupted = V–vi.)',
					],
					sound: progression([55, 59, 62], [48, 52, 55, 60]),
					range: [48, 71],
				},
				{ text: [], task: cadenceQuestion(C_MAJOR, [5, 1]) },
				{ text: [], task: cadenceQuestion(C_MAJOR, [5, 6]) },
			],
		},
		{
			id: 'progressions',
			title: 'Progressions and voice leading',
			summary: 'I–IV–V–I, ii–V–I, I–V–vi–IV',
			pages: [
				{
					text: [
						'Common progressions: **I–IV–V–I**, **ii–V–I** (the core of jazz), **I–V–vi–IV** (countless pop songs), **vi–ii–V–I** (falling fifths).',
						'On the piano, don’t jump your hand from root position to root position: pick the **inversion** that moves each finger the least. Notes the chords share stay; the others move by step. C (C E G) → F/C (C F A) → G/B (B D G) → C.',
					],
					sound: progression([60, 64, 67], [60, 65, 69], [59, 62, 67], [60, 64, 67]),
					range: [55, 79],
				},
				{ text: ['Play F/C: F major with C in the bass, close to C E G.'], task: playChord('Play F/C.', invertedNotes(diatonicChord(C_MAJOR, 4, false, 3), 2)!, { bass: true, explain: 'F major (F A C) with C lowest: C F A. From C E G, C stays, E→F and G→A step up.' }) },
				{ text: [], task: playChord('Play G/B.', invertedNotes(diatonicChord(C_MAJOR, 5, false, 3), 1)!, { bass: true, explain: 'G major (G B D) with B lowest: B D G. From C E G, C→B, E→D step down, G stays.' }) },
			],
		},
		{
			id: 'non-chord-tones',
			title: 'Non-chord tones',
			summary: 'Passing, neighbor, suspension, appoggiatura',
			pages: [
				{
					text: [
						'Melodies use notes outside the chord. A **passing note** steps between two chord notes (C D E over C major: D passes). A **neighbor note** steps away and back (E F E).',
						'A **suspension** holds a note over into the next chord, where it clashes, then **resolves down by step**. An **appoggiatura** is **leapt to** on the beat, then resolves by step.',
					],
					staff: { clef: 'treble', notes: [['C4'], ['D4'], ['E4']] },
					range: [60, 83],
				},
				{ text: [], task: choose('Over a C major chord the tune goes E F E. What is the F?', 'a neighbor note', ['a passing note', 'a suspension', 'a chord note'], { explain: 'It steps away from E and comes back: a neighbor note.', noPiano: true }) },
				{ text: [], task: choose('A note is held into the next chord, clashes, then falls a step. That is …', 'a suspension', ['an appoggiatura', 'a passing note', 'a neighbor note'], { explain: 'Held over (prepared), dissonant, resolved down by step: a suspension.', noPiano: true }) },
			],
		},
		{
			id: 'secondary-dominants',
			title: 'Secondary dominants',
			summary: 'V/V and friends',
			pages: [
				{
					text: [
						'Any major or minor chord of a key can get **its own dominant**, as if it were a tonic for a moment. In C major, the dominant of G (V) is **D**: written **V/V** ("five of five"), or **V7/V** = D7.',
						'The new accidental is the borrowed leading note: **F♯** leads to G. Its leading-note chord works too: **vii°/V** = F♯°.',
					],
					marks: [62, 66, 69],
					sound: progression([62, 66, 69], [55, 59, 62]),
					range: [55, 79],
				},
				{ text: [], task: playSecondary(C_MAJOR, 5, false)! },
				{ text: [], task: playSecondary(C_MAJOR, 2, true)! },
			],
		},
		{
			id: 'borrowed-modulation',
			title: 'Borrowed chords and modulation',
			summary: 'iv, ♭VI, ♭VII; changing key',
			pages: [
				{
					text: [
						'A major key can **borrow** chords from its **parallel minor**: in C major, **iv** (Fm), **♭VI** (A♭), **♭VII** (B♭), **♭III** (E♭). They add color and melancholy.',
						'**Modulation** moves to a new key for longer, often through a **pivot chord** that belongs to both keys (in C → G: Am is vi in C and ii in G), and is confirmed by the new key’s **V–I** (D–G).',
					],
					marks: [65, 68, 72],
					sound: progression([60, 64, 67], [60, 65, 68], [60, 64, 67]),
					range: [60, 83],
				},
				{ text: [], task: playBorrowed(C_MAJOR, 0)! },
				{ text: [], task: choose('Am leads from C major to G major. In G major, Am is …', 'ii', ['vi', 'iii', 'IV'], { explain: 'G A B C D E F♯: A is degree 2, and Am (A C E) is ii in G.', noPiano: true }) },
			],
		},
		{
			id: 'chromatic-chords',
			title: 'Neapolitan and augmented sixth chords',
			summary: '♭II6 and It+6',
			pages: [
				{
					text: [
						'The **Neapolitan** is a major chord on the **lowered 2nd** degree, usually in first inversion: in C, **D♭/F** (F A♭ D♭), written ♭II6 (or N6). It is a predominant, leading to V.',
						'**Augmented sixth** chords put **♭6** in the bass against **♯4** above: in C, A♭ and F♯, an augmented 6th. Both notes move out by a half step to the octave G of V. The Italian (It+6) adds the tonic (A♭ C F♯); the French adds the 2nd, the German the ♭3rd.',
					],
					marks: [56, 60, 66],
					sound: progression([56, 60, 66], [55, 59, 62, 67]),
					range: [48, 71],
				},
				{ text: [], task: playChord('Play the Neapolitan of C major in first inversion (D♭/F).', ['F4', 'Ab4', 'Db5'], { bass: true, explain: 'D♭ major (D♭ F A♭) with F lowest: F A♭ D♭.' }) },
			],
		},
	],
	levels: [
		{
			points: 1, text: 'Triads by numeral in major keys', after: 'major-chords',
			how: '**D major: V**: play the chord the Roman numeral names in that key: built on that degree of the scale, with the key’s notes. Then Check.',
		},
		{
			points: 2, text: 'Every triad, major and minor keys', after: 'minor-chords',
			how: 'Play the chord the numeral names in the key: upper case is major, lower case minor, **°** diminished. Minor keys raise the 7th for V and vii°.',
		},
		{
			points: 3, text: 'Name a chord’s numeral', after: 'minor-chords',
			how: 'A chord is shown in a key (Hear it plays it): choose its Roman numeral (the degree of its root).',
		},
		{
			points: 4, text: 'Seventh chords and cadences', after: 'cadences',
			how: 'Play the seventh chord the numeral names in the key, or hear a cadence (the last two chords) and choose its kind: authentic V–I, plagal IV–I, half (ends on V), deceptive V–vi.',
		},
		{
			points: 5, text: 'Secondary dominants, borrowed chords', after: 'borrowed-modulation',
			how: '**V7/vi**: the dominant (7th) of the chord after the slash: a 5th above its root. **(from F minor)**: a chord borrowed from the parallel minor. Play it, then Check.',
		},
		// (added later, so after the others on the wheel: a level's points identify its stored rounds)
		{
			points: 6, text: 'Tonic, predominant, dominant', after: 'function',
			how: 'Choose a chord’s function in the key: **tonic** (home: I, i), **predominant** (ii, IV, vi) or **dominant** (V, vii°); or pick the chord with the function asked.',
		},
		{
			points: 7, text: 'Inversion figures', after: 'figures',
			how: 'Play the chord in the inversion its figure names (**6** 3rd in the bass, **6/4** 5th; for sevenths **6/5**, **4/3**, **4/2**), or choose the figure.',
		},
		{
			points: 8, text: 'Non-chord tones', after: 'non-chord-tones',
			how: 'A short passage is shown (Hear it plays it): choose what the note asked about is: a passing note, a neighbor note, a suspension or an appoggiatura.',
		},
		{
			points: 9, text: 'Neapolitan and Italian sixth', after: 'chromatic-chords',
			how: 'Play the chromatic chord in the key: **♭II6** (Neapolitan): a major chord on the lowered 2nd degree, its 3rd in the bass; **It+6** (Italian sixth): ♭6 in the bass, the tonic and ♯4.',
		},
	],
	drill: (rank, random) => DRILLS[rank - 1]!(random),
};

const DRILLS: readonly ((random: Random) => Question[])[] = [
	(random) => rounds(random, [1, 2, 4, 5, 6] as Degree[], ROUND_LENGTH, (d) => playDegree(random.pick(MAJORS), d)),
	(random) => rounds(random, DEGREES, ROUND_LENGTH, (d, i) => playDegree(i % 2 ? random.pick(MINORS) : random.pick(MAJORS), d)),
	(random) => rounds(random, DEGREES, ROUND_LENGTH, (d, i) => nameDegree(i % 3 === 2 ? random.pick(MINORS) : random.pick(MAJORS), d, random)),
	(random) =>
		rounds(random, DEGREES, ROUND_LENGTH, (d, i) => (i % 2 ? cadenceQuestion(random.pick(MAJORS), random.pick(CADENCES), random) : playDegree(random.pick(MAJORS), d, true))),
	(random) =>
		Array.from({ length: ROUND_LENGTH }, (_, i) =>
			retry(() => {
				const key = random.pick(MAJORS);
				return i % 3 === 2 ? playBorrowed(key, random.int(BORROWED.length)) : playSecondary(key, random.pick(tonicizable(key)), random.int(2) === 1);
			}),
		),
	(random) =>
		rounds(random, [1, 2, 4, 5, 6, 7] as Degree[], ROUND_LENGTH, (d, i) => {
			const key = i % 3 === 2 ? random.pick(MINORS) : random.pick(MAJORS);
			return i % 2 ? chordOfFunction(key, functionOf(d)!, random) : functionQuestion(key, d, random);
		}),
	(random) =>
		Array.from({ length: ROUND_LENGTH }, (_, i) =>
			i % 3 === 2
				? nameFigure(1 + random.int(3), random)
				: retry(() => (i % 3 === 1 ? playFigure(random.pick(MAJORS), 5, 1 + random.int(3), true) : playFigure(random.pick(MAJORS), random.pick([1, 2, 4, 5, 6] as Degree[]), 1 + random.int(2), false))),
		),
	(random) => rounds(random, TONES, ROUND_LENGTH, (kind) => retry(() => nonChordTone(random.pick(MAJORS.slice(0, 5)), kind, random))),
	(random) => Array.from({ length: ROUND_LENGTH }, (_, i) => retry(() => playChromatic(random.pick(i % 3 === 2 ? MINORS : MAJORS), i % 2 === 1))),
];
