/** Topic 3: rhythm — note values, dots, rests, time signatures, simple and compound meter. */
import { beatUnit, beatsOf, beatsPerBar, beatsText, isCompound, lengthOf, meterName, valueName, NOTE_VALUES, type RhythmItem, type TimeSignature } from '../../music/rhythm';
import { choose, chooseInOrder, distractors, rounds, withArticle } from '../ask';
import { ROUND_LENGTH, type Question } from '../quiz';
import type { Random } from '../random';
import type { TopicDef } from '../topic';

const QUARTER: RhythmItem = { value: 'quarter' };
const BEAT_OPTIONS = ['¼', '½', '1', '1½', '2', '3', '4'];

/** "How many beats?" for one note in 4/4 (quarter = 1 beat) */
function beatsQuestion(item: RhythmItem): Question {
	const right = beatsText(beatsOf(item, QUARTER));
	const options = BEAT_OPTIONS.includes(right) ? BEAT_OPTIONS : [...BEAT_OPTIONS, right];
	const dot = item.dotted ? ` A dot adds half: ${beatsText(beatsOf({ value: item.value }, QUARTER))} + ${beatsText(beatsOf({ value: item.value }, QUARTER) / 2)}.` : '';
	return chooseInOrder('Beats (in 4/4)?', options, right, {
		rhythm: { items: [item] },
		noPiano: true,
		explain: `${withArticle(valueName(item)).replace(/^a/, 'A')} lasts ${right} ${beatsOf(item, QUARTER) > 1 ? 'beats' : 'beat'} when a quarter note is one beat.${dot}`,
	});
}

const TIMES: readonly TimeSignature[] = [
	{ top: 2, bottom: 4 },
	{ top: 3, bottom: 4 },
	{ top: 4, bottom: 4 },
	{ top: 2, bottom: 2 },
	{ top: 3, bottom: 8 },
	{ top: 6, bottom: 8 },
	{ top: 9, bottom: 8 },
	{ top: 12, bottom: 8 },
];

const ITEMS: readonly RhythmItem[] = [
	{ value: 'whole' },
	{ value: 'half' },
	{ value: 'half', dotted: true },
	{ value: 'quarter' },
	{ value: 'quarter', dotted: true },
	{ value: 'eighth' },
	{ value: 'sixteenth' },
];

const RESTS: readonly RhythmItem[] = (['whole', 'half', 'quarter', 'eighth'] as const).map((value) => ({ value, rest: true }));

/** A measure of 4/4 or 3/4 missing its last note: which value completes it? */
function completeBar(random: Random): Question {
	const time = random.pick([{ top: 4, bottom: 4 }, { top: 3, bottom: 4 }] as const);
	const measure = time.top * 8;
	const missing = random.pick(ITEMS.filter((i) => lengthOf(i) <= measure - 4 && i.value !== 'sixteenth'));
	const items: RhythmItem[] = [];
	let left = measure - lengthOf(missing);
	while (left > 0) {
		const fits = ITEMS.filter((i) => lengthOf(i) <= left && i.value !== 'sixteenth' && lengthOf(i) >= 4);
		const item = random.pick(fits);
		items.push(item);
		left -= lengthOf(item);
	}
	const right = valueName(missing).replace(' note', '');
	const wrong = ITEMS.filter((i) => lengthOf(i) !== lengthOf(missing)).map((i) => valueName(i).replace(' note', ''));
	return choose('Missing note?', right, random.shuffle(wrong).slice(0, 3), {
		rhythm: { time: [time.top, time.bottom], items },
		noPiano: true,
		explain: `A measure of ${time.top}/${time.bottom} holds ${time.top} quarter-note beats; the notes shown add up to ${beatsText((measure - lengthOf(missing)) / 8)}, so ${beatsText(lengthOf(missing) / 8)} ${lengthOf(missing) <= 8 ? 'beat is' : 'beats are'} missing: ${withArticle(right)}.`,
	}, random);
}

function meterQuestion(time: TimeSignature, random: Random): Question {
	const right = meterName(time);
	const all = ['simple duple', 'simple triple', 'simple quadruple', 'compound duple', 'compound triple', 'compound quadruple'];
	const unit = beatUnit(time);
	return choose(`${time.top}/${time.bottom} is …`, right, distractors(random, right, all, 3), {
		rhythm: { time: [time.top, time.bottom], items: [{ value: unit.value, dotted: unit.dotted }] },
		noPiano: true,
		explain: isCompound(time)
			? `${time.top}/${time.bottom} is compound: the beat is ${withArticle(valueName(unit))} (three ${time.bottom === 8 ? 'eighths' : 'notes'}), so it has ${beatsPerBar(time)} beats: ${right}.`
			: `${time.top}/${time.bottom} is simple: ${time.top} beats of ${withArticle(valueName(unit))}, each splitting in two: ${right}.`,
	}, random);
}

export const RHYTHM: TopicDef = {
	name: 'Rhythm',
	tagline: 'How long notes last, and how beats make measures.',
	labels: 'c',
	lessons: [
		{
			id: 'values',
			title: 'Note values',
			summary: 'Whole, half, quarter, eighth, sixteenth',
			pages: [
				{
					text: [
						'A note’s **shape** says how long it lasts. Each value lasts **half as long** as the one before: a **whole** note, a **half** note (hollow, with a stem), a **quarter** note (filled), an **eighth** (one flag), a **sixteenth** (two flags).',
						'Most music counts in **beats**, and usually the quarter note is one beat: a half note is 2 beats, a whole note 4, an eighth ½.',
					],
					rhythm: { items: NOTE_VALUES.map((value) => ({ value })) },
					noPiano: true,
				},
				{ text: [], task: beatsQuestion({ value: 'half' }) },
				{ text: [], task: beatsQuestion({ value: 'whole' }) },
				{ text: [], task: beatsQuestion({ value: 'eighth' }) },
			],
		},
		{
			id: 'dots-rests',
			title: 'Dots, ties and rests',
			summary: 'Longer notes, and silences',
			pages: [
				{
					text: [
						'A **dot** after a note adds **half of its value**: a dotted half note is 2 + 1 = **3** beats, a dotted quarter 1 + ½ = **1½**.',
						'A **tie** (a curve joining two notes of the same pitch) makes one long sound of both lengths.',
						'A **rest** is a silence, with a value like a note: a whole rest hangs below a line, a half rest sits on it; a quarter rest is a zigzag.',
					],
					rhythm: { items: [{ value: 'half', dotted: true }, { value: 'quarter', dotted: true }, { value: 'whole', rest: true }, { value: 'half', rest: true }, { value: 'quarter', rest: true }] },
					noPiano: true,
				},
				{ text: [], task: beatsQuestion({ value: 'half', dotted: true }) },
				{ text: [], task: beatsQuestion({ value: 'quarter', dotted: true }) },
				{ text: [], task: beatsQuestion({ value: 'half', rest: true }) },
			],
		},
		{
			id: 'time-signatures',
			title: 'Time signatures',
			summary: 'Beats per measure, and which note is the beat',
			pages: [
				{
					text: [
						'Music is divided into **measures** by **bar lines**. The **time signature** at the start says what a measure holds. In **simple** meters the top number is the number of **beats per measure** and the bottom number the **note value of a beat**: 4 = quarter, 2 = half, 8 = eighth.',
						'**4/4**: four quarter-note beats (counted "1 & 2 & 3 & 4 &"). **3/4**: three, like a waltz. **2/2** ("cut time"): two half-note beats. Every measure must add up exactly. (In printed music, eighth notes within a beat are usually joined by **beams** instead of separate flags.)',
					],
					rhythm: { time: [3, 4], items: [{ value: 'half' }, { value: 'quarter' }] },
					noPiano: true,
				},
				{
					text: [],
					task: chooseInOrder('How many quarter-note beats does a measure of 3/4 hold?', ['2', '3', '4', '6'], '3', { noPiano: true, explain: 'The top number: 3 beats; the bottom 4 says each is a quarter note.' }),
				},
				{
					text: [],
					task: chooseInOrder('In 2/2, which note is one beat?', ['quarter note', 'half note', 'whole note'], 'half note', { noPiano: true, explain: 'The bottom number 2 means a half note is the beat: two half-note beats per measure.' }),
				},
				{ text: ['Now find the missing note.'], task: completeBarFixed() },
			],
		},
		{
			id: 'compound',
			title: 'Simple and compound meter',
			summary: '6/8 has two beats, not six',
			pages: [
				{
					text: [
						'In **simple** meters each beat splits in **two** (a quarter into two eighths). In **compound** meters each beat splits in **three**: the beat is a **dotted** note.',
						'**6/8** has **two** beats, each a dotted quarter (three eighths): ONE-two-three FOUR-five-six. 9/8 has three beats, 12/8 four.',
						'Meters are also named by their beats per measure: **duple** (2), **triple** (3), **quadruple** (4). So 6/8 is compound duple, 3/4 simple triple.',
					],
					rhythm: { time: [6, 8], items: [{ value: 'quarter', dotted: true }, { value: 'quarter', dotted: true }] },
					noPiano: true,
				},
				{ text: [], task: chooseInOrder('How many beats does a measure of 6/8 have?', ['2', '3', '6'], '2', { noPiano: true, explain: '6/8 is compound: six eighths grouped in two dotted-quarter beats.' }) },
				{ text: [], task: chooseInOrder('What kind of meter is 9/8?', ['simple triple', 'compound triple', 'compound duple'], 'compound triple', { noPiano: true, explain: 'Nine eighths in three groups of three: three dotted-quarter beats, compound triple.' }) },
			],
		},
		{
			id: 'triplets',
			title: 'Triplets, pickups and syncopation',
			summary: 'Three in the time of two; starting before the beat',
			pages: [
				{
					text: [
						'A **triplet** fits **three notes in the time of two**: three triplet eighths, marked with a 3, fill one quarter-note beat.',
						'A piece may start with an incomplete measure, a **pickup** (anacrusis): the missing beats are taken from the last measure.',
						'**Syncopation** puts accents **off the beat**: on the "&", or on notes held across a beat.',
					],
					noPiano: true,
				},
				{ text: [], task: chooseInOrder('How many triplet eighths fill one quarter-note beat?', ['2', '3', '4'], '3', { noPiano: true, explain: 'A triplet puts three notes in the time of two: three triplet eighths = two normal eighths = one quarter.' }) },
				{ text: [], task: chooseInOrder('A piece in 4/4 starts with a one-beat pickup. How many beats does its last measure have?', ['1', '3', '4'], '3', { noPiano: true, explain: 'The pickup borrows its beat from the last measure: 4 − 1 = 3 beats.' }) },
			],
		},
	],
	levels: [
		{
			points: 1, text: 'Note values in beats', after: 'values',
			how: 'A note is shown: choose how many beats it lasts in the meter given, where a quarter note is one beat.',
		},
		{
			points: 2, text: 'Dots and rests', after: 'dots-rests',
			how: 'A note or a rest is shown, some dotted (a dot adds half the value): choose how many beats it lasts.',
		},
		{
			points: 3, text: 'Complete the measure', after: 'time-signatures',
			how: 'A measure is shown with one note missing: choose the note that fills it up to the time signature.',
		},
		{
			points: 4, text: 'Simple and compound meters', after: 'compound',
			how: 'A time signature is shown: choose its kind. **Simple** beats split in two, **compound** beats in three (6/8, 9/8, 12/8); duple, triple and quadruple count the beats.',
		},
		{
			points: 5, text: 'Mixed, with triplets and pickups', after: 'triplets',
			how: 'Mixed questions: note values, missing notes, meters, triplets (three in the time of two), syncopation and pickups (a pickup measure takes its beats from the last one).',
		},
	],
	drill: (rank, random) => DRILLS[rank - 1]!(random),
};

function completeBarFixed(): Question {
	return choose('Which note completes this measure of 4/4?', 'half', ['quarter', 'whole', 'dotted half'], {
		rhythm: { time: [4, 4], items: [{ value: 'quarter' }, { value: 'quarter' }] },
		noPiano: true,
		explain: 'Two quarter notes are 2 beats; 4/4 needs 4: a half note (2 beats) completes it.',
	});
}

const TRIPLETS: readonly ((random: Random) => Question)[] = [
	() => chooseInOrder('Triplet eighths in one quarter?', ['2', '3', '4'], '3', { noPiano: true, explain: 'Three triplet eighths take the time of two eighths: one quarter.' }),
	() => chooseInOrder('Triplet quarters in one half?', ['2', '3', '4'], '3', { noPiano: true, explain: 'A triplet fits three in the time of two: three triplet quarters = two quarters = one half note.' }),
	(random) => {
		const up = random.pick([1, 2]);
		const time = random.pick([3, 4]);
		const right = String(time - up);
		return chooseInOrder(`${time}/4, ${up}-beat pickup: beats in the last measure?`, ['1', '2', '3', '4'].filter((o) => Number(o) <= time), right, {
			noPiano: true,
			explain: `The pickup takes its beats from the last measure: ${time} − ${up} = ${right}.`,
		});
	},
	() =>
		chooseInOrder('Syncopation: the accent?', ['on beat 1', 'on beats 1 and 3', 'off the beat'], 'off the beat', {
			noPiano: true,
			explain: 'Syncopation accents notes between the beats (on the "&") or held across a beat.',
		}),
];

const DRILLS: readonly ((random: Random) => Question[])[] = [
	(random) => rounds(random, ITEMS.filter((i) => !i.dotted), ROUND_LENGTH, (item) => beatsQuestion(item)),
	(random) =>
		rounds(random, [...ITEMS, ...RESTS], ROUND_LENGTH, (item) => beatsQuestion(item)),
	(random) => Array.from({ length: ROUND_LENGTH }, () => completeBar(random)),
	(random) => rounds(random, TIMES, ROUND_LENGTH, (time) => meterQuestion(time, random)),
	(random) =>
		Array.from({ length: ROUND_LENGTH }, (_, i) => {
			if (i % 3 === 0) return random.pick(TRIPLETS)(random);
			if (i % 3 === 1) return completeBar(random);
			return meterQuestion(random.pick(TIMES), random);
		}),
];
