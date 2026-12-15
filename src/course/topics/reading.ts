/** Topic 2: reading notes — treble and bass clef, the grand staff, ledger lines, accidentals. */
import { midiOf, n, noteName, spellKey, staffStep, type Note } from '../../music/notes';
import { pianoWindow, playKey, rounds } from '../ask';
import { ROUND_LENGTH, type Question } from '../quiz';
import type { Random } from '../random';
import type { TopicDef } from '../topic';

type Clef = 'treble' | 'bass';

/** The bottom line of each clef: E4 (treble), G2 (bass) */
const BOTTOM: Record<Clef, number> = { treble: staffStep(n('E4')), bass: staffStep(n('G2')) };
const ORDINALS = ['bottom', '2nd', 'middle', '4th', 'top'];

const NTH = ['1st', '2nd', '3rd', '4th'];

/** Where a note sits: "on the 2nd line of the treble staff", "on the 2nd ledger line below the bass staff" */
export function placeOnStaff(x: Note, clef: Clef): string {
	const staff = `the ${clef} staff`;
	const pos = staffStep(x) - BOTTOM[clef];
	if (pos >= 0 && pos <= 8) return pos % 2 === 0 ? `on the ${ORDINALS[pos / 2]} line of ${staff}` : `in the ${NTH[(pos - 1) / 2]} space (from the bottom) of ${staff}`;
	if (pos === -1) return `just below ${staff}`;
	if (pos === 9) return `just above ${staff}`;
	const where = pos < 0 ? 'below' : 'above';
	const off = pos < 0 ? -pos : pos - 8;
	const ledger = Math.floor(off / 2);
	return off % 2 === 0 ? `on the ${NTH[ledger - 1]} ledger line ${where} ${staff}` : `just ${where} the ${NTH[ledger - 1]} ledger line ${pos < 0 ? 'under' : 'over'} ${staff}`;
}

const MNEMONIC: Record<Clef, string> = {
	treble: 'Treble clef: lines E G B D F, spaces F A C E (from the bottom).',
	bass: 'Bass clef: lines G B D F A, spaces A C E G (from the bottom).',
};

/** A grand staff puts middle C and up on the treble staff, lower notes on the bass staff (as the drawing does) */
function clefOnGrand(x: Note): Clef {
	return staffStep(x) >= staffStep(n('C4')) ? 'treble' : 'bass';
}

/**
 * Play a note shown on a staff. The piano shows two octaves around it: placed at random in drills,
 * from the C an octave below in lessons (no `random`).
 */
function readQuestion(x: Note, staff: Clef | 'grand', random?: Random): Question {
	const clef = staff === 'grand' ? clefOnGrand(x) : staff;
	const key = midiOf(x);
	const plain = spellKey(key, x.acc < 0 ? 'flat' : 'sharp');
	const otherName = plain.letter !== x.letter ? ` That is the key ${noteName(plain)}.` : '';
	const start = Math.max(24, key - (((key % 12) + 12) % 12) - 12);
	return playKey('Play this note.', x, {
		staff: { clef: staff, notes: [[noteName(x, 'ascii')]] },
		explain: `${noteName(x)} sits ${placeOnStaff(x, clef)}.${otherName} ${MNEMONIC[clef]}`,
		range: random ? pianoWindow(random, key) : [start, start + 23],
		labels: 'c',
	});
}

const fixed = (text: string, staff: Clef | 'grand') => readQuestion(n(text), staff);

const range = (from: string, to: string): Note[] => {
	const out: Note[] = [];
	for (let step = staffStep(n(from)); step <= staffStep(n(to)); step++) out.push({ letter: (step % 7) as Note['letter'], acc: 0, octave: Math.floor(step / 7) });
	return out;
};

export const READING: TopicDef = {
	name: 'Reading notes',
	tagline: 'From the staff to the key: treble, bass and the grand staff.',
	labels: 'c',
	lessons: [
		{
			id: 'treble',
			title: 'The staff and the treble clef',
			summary: 'Lines E G B D F, spaces F A C E',
			pages: [
				{
					text: [
						'Music is written on a **staff** of five lines. A note sits **on a line** or **in a space**; each step up (line to space to line) is the next letter.',
						'The **treble clef** (or G clef) curls around the 2nd line: that line is **G4**, the G above middle C. From the bottom, the lines are **E G B D F** ("Every Good Boy Does Fine"), the spaces **F A C E**.',
					],
					staff: { clef: 'treble', notes: [['E4'], ['G4'], ['B4'], ['D5'], ['F5']] },
					range: [60, 83],
					labels: 'c',
				},
				{ text: ['Play what you read: the Cs show their numbers.'], task: fixed('G4', 'treble') },
				{ text: [], task: fixed('E4', 'treble') },
				{ text: [], task: fixed('A4', 'treble') },
				{ text: [], task: fixed('D5', 'treble') },
				{ text: [], task: fixed('F5', 'treble') },
			],
		},
		{
			id: 'bass',
			title: 'The bass clef',
			summary: 'Lines G B D F A, spaces A C E G',
			pages: [
				{
					text: [
						'Low notes are written with the **bass clef** (or F clef). Its two dots surround the 4th line: that line is **F3**, the F below middle C.',
						'From the bottom, the lines are **G B D F A** ("Good Boys Do Fine Always"), the spaces **A C E G** ("All Cows Eat Grass").',
					],
					staff: { clef: 'bass', notes: [['G2'], ['B2'], ['D3'], ['F3'], ['A3']] },
					range: [36, 59],
					labels: 'c',
				},
				{ text: [], task: fixed('F3', 'bass') },
				{ text: [], task: fixed('G2', 'bass') },
				{ text: [], task: fixed('C3', 'bass') },
				{ text: [], task: fixed('A3', 'bass') },
			],
		},
		{
			id: 'grand',
			title: 'The grand staff and middle C',
			summary: 'Both staves together; middle C between them',
			pages: [
				{
					text: [
						'Piano music uses both staves at once, joined by a brace: the **grand staff**. The right hand mostly reads the treble staff, the left hand the bass staff.',
						'**Middle C** sits between them on its own short line: one line below the treble staff, or one line above the bass staff. Both mean the same key, C4.',
					],
					staff: { clef: 'grand', notes: [['C4']] },
					range: [48, 71],
					labels: 'c',
				},
				{ text: [], task: fixed('C4', 'grand') },
				{ text: [], task: fixed('B3', 'grand') },
				{ text: [], task: fixed('D4', 'grand') },
			],
		},
		{
			id: 'ledger',
			title: 'Ledger lines',
			summary: 'Short lines above and below the staff',
			pages: [
				{
					text: [
						'Notes above or below the staff get short extra lines: **ledger lines**. Keep counting letters line, space, line.',
						'Landmarks: **A5** on the 1st ledger line above treble, **C6** on the 2nd; **E2** on the 1st below bass, **C2** on the 2nd.',
					],
					staff: { clef: 'treble', notes: [['A5'], ['C6']] },
					range: [72, 95],
					labels: 'c',
				},
				{ text: [], task: fixed('A5', 'treble') },
				{ text: [], task: fixed('C6', 'treble') },
				{ text: [], task: fixed('E2', 'bass') },
				{ text: [], task: fixed('C2', 'bass') },
			],
		},
		{
			id: 'accidentals-staff',
			title: 'Accidentals on the staff',
			summary: '♯ ♭ ♮ before the note, until the bar line',
			pages: [
				{
					text: [
						'A sharp, flat or natural is written **before** the note, on the same line or space. It lasts until the next **bar line** (the vertical line between measures), and only for that line or space, not other octaves.',
					],
					staff: { clef: 'treble', notes: [['F#4'], ['Bb4']] },
					range: [60, 83],
					labels: 'c',
				},
				{ text: [], task: fixed('F#4', 'treble') },
				{ text: [], task: fixed('Bb4', 'treble') },
				{ text: [], task: fixed('Eb3', 'bass') },
				{ text: [], task: fixed('C#5', 'treble') },
			],
		},
	],
	levels: [
		{
			points: 1, text: 'Treble clef', after: 'treble',
			how: 'A note is shown on the treble staff: play that exact key. Lines E G B D F, spaces F A C E, from the bottom.',
		},
		{
			points: 2, text: 'Bass clef', after: 'bass',
			how: 'A note is shown on the bass staff: play that exact key. Lines G B D F A, spaces A C E G, from the bottom.',
		},
		{
			points: 3, text: 'Both clefs', after: 'grand',
			how: 'A note is shown on the treble or the bass staff (look at the clef): play that exact key.',
		},
		{
			points: 4, text: 'Ledger lines', after: 'ledger',
			how: 'A note is shown, some on ledger lines above or below the staff: count the lines and spaces on from the staff, then play that exact key.',
		},
		{
			points: 5, text: 'With sharps and flats', after: 'accidentals-staff',
			how: 'A note is shown, some with a sharp or a flat in front: play that exact key (♯ the next key up, ♭ the next key down).',
		},
	],
	drill: (rank, random) => DRILLS[rank - 1]!(random),
};

const TREBLE = range('C4', 'G5');
const BASS = range('E2', 'C4');
const LEDGER_TREBLE = [...range('G3', 'C4'), ...range('A5', 'C6')];
const LEDGER_BASS = [...range('C2', 'F2'), ...range('C4', 'E4')];

const DRILLS: readonly ((random: Random) => Question[])[] = [
	(random) => rounds(random, TREBLE, ROUND_LENGTH, (x) => readQuestion(x, 'treble', random)),
	(random) => rounds(random, BASS, ROUND_LENGTH, (x) => readQuestion(x, 'bass', random)),
	(random) =>
		rounds(random, [...TREBLE, ...BASS.slice(0, -1)], ROUND_LENGTH, (x) => readQuestion(x, 'grand', random)),
	(random) =>
		rounds(random, [...LEDGER_TREBLE.map((x) => [x, 'treble'] as const), ...LEDGER_BASS.map((x) => [x, 'bass'] as const)], ROUND_LENGTH, ([x, clef]) => readQuestion(x, clef, random)),
	(random) =>
		rounds(random, [...TREBLE.map((x) => [x, 'treble'] as const), ...BASS.map((x) => [x, 'bass'] as const)], ROUND_LENGTH, ([x, clef]) =>
			readQuestion({ ...x, acc: random.pick([1, -1, 1, -1, 0] as const) }, clef, random),
		),
];
