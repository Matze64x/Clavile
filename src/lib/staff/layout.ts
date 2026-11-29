/**
 * Where everything on a staff goes (SVG units: 10 between staff lines, so a step, line to space, is
 * 5). The Staff component only draws what this computes.
 */
import { signatureLetters, signatureNotes } from '../../music/keys';
import { parseNote, staffStep, type Accidental, type Note } from '../../music/notes';
import type { StaffView } from '../../course/quiz';

export type Clef = 'treble' | 'bass';

export const LINE_GAP = 10;
const STEP = LINE_GAP / 2;
/** The y of each staff's top line */
const TOP: Record<'single' | 'grandTreble' | 'grandBass', number> = { single: 40, grandTreble: 40, grandBass: 130 };
/** The staff step of each clef's top line: F5, A3 */
const TOP_STEP: Record<Clef, number> = { treble: staffStep({ letter: 3, octave: 5 }), bass: staffStep({ letter: 5, octave: 3 }) };

export interface StaffPlacement {
	readonly clef: Clef;
	/** y of the top line */
	readonly top: number;
}

export interface PlacedNote {
	readonly x: number;
	readonly y: number;
	/** The sign written before it (null: none, 0: a natural), and where it goes */
	readonly accidental: Accidental | null;
	readonly accidentalX: number;
	/** y of each ledger line it needs */
	readonly ledgers: readonly number[];
	/** Pushed right, beside a neighbour a step away in the same chord */
	readonly shifted: boolean;
}

export interface StaffLayout {
	readonly width: number;
	/** The top of the drawing (the view box starts there) and its height */
	readonly minY: number;
	readonly height: number;
	readonly staves: readonly StaffPlacement[];
	readonly signature: readonly { x: number; y: number; acc: Accidental }[];
	readonly time: { x: number; top: string; bottom: string } | null;
	readonly notes: readonly PlacedNote[];
}

/** y of a note's step on a staff */
export function stepY(staff: StaffPlacement, step: number): number {
	return staff.top + (TOP_STEP[staff.clef] - step) * STEP;
}

/** The staff of a grand staff a note goes on: middle C and up on the treble */
function staffFor(staves: readonly StaffPlacement[], note: Note): StaffPlacement {
	if (staves.length === 1) return staves[0]!;
	return staffStep(note) >= staffStep({ letter: 0, octave: 4 }) ? staves[0]! : staves[1]!;
}

function ledgersFor(staff: StaffPlacement, step: number): number[] {
	const top = TOP_STEP[staff.clef];
	const bottom = top - 8;
	const out: number[] = [];
	for (let s = top + 2; s <= step; s += 2) out.push(stepY(staff, s));
	for (let s = bottom - 2; s >= step; s -= 2) out.push(stepY(staff, s));
	return out;
}

export function layoutStaff(view: StaffView): StaffLayout {
	const grand = view.clef === 'grand';
	const staves: StaffPlacement[] = grand
		? [
				{ clef: 'treble', top: TOP.grandTreble },
				{ clef: 'bass', top: TOP.grandBass },
			]
		: [{ clef: view.clef as Clef, top: TOP.single }];
	let x = 48;
	const key = view.key ?? 0;
	const signature = staves.flatMap((staff) =>
		signatureNotes(key, staff.clef).map((n, i) => ({ x: x + i * 10, y: stepY(staff, staffStep(n)), acc: n.acc })),
	);
	x += Math.abs(key) * 10 + (key ? 8 : 0);
	const time = view.time ? { x: x + 8, top: String(view.time[0]), bottom: String(view.time[1]) } : null;
	if (time) x += 24;

	// accidentals: what the key signature implies, then what earlier notes in the bar changed
	const implied = new Map(signatureLetters(key).map((s) => [s.letter, s.acc]));
	const current = new Map<string, Accidental>();
	const notes: PlacedNote[] = [];
	const groups = view.notes ?? [];
	x += 22;
	for (const group of groups) {
		const parsed = group.map((t) => parseNote(t)!).sort((a, b) => staffStep(a) - staffStep(b));
		// accidentals of a chord: from the top down, each in the first column free of signs less
		// than a 6th away (the usual way, so close ones never overlap)
		const signed = parsed.filter((n) => (current.get(`${n.letter}/${n.octave}`) ?? implied.get(n.letter) ?? 0) !== n.acc);
		const columnOf = new Map<Note, number>();
		for (const n of [...signed].reverse()) {
			let column = 0;
			while ([...columnOf].some(([m, c]) => c === column && Math.abs(staffStep(m) - staffStep(n)) < 6)) column++;
			columnOf.set(n, column);
		}
		const columns = columnOf.size ? Math.max(...columnOf.values()) + 1 : 0;
		const noteX = x + columns * 11;
		let previous: number | null = null;
		let shiftedBefore = false;
		for (const n of parsed) {
			const staff = staffFor(staves, n);
			const step = staffStep(n);
			const id = `${n.letter}/${n.octave}`;
			const expected = current.get(id) ?? implied.get(n.letter) ?? 0;
			const accidental = expected === n.acc ? null : n.acc;
			current.set(id, n.acc);
			const shifted: boolean = previous !== null && step - previous === 1 && !shiftedBefore;
			shiftedBefore = shifted;
			previous = step;
			notes.push({ x: noteX + (shifted ? 12 : 0), y: stepY(staff, step), accidental, accidentalX: noteX - 15 - 11 * (columnOf.get(n) ?? 0), ledgers: ledgersFor(staff, step), shifted });
		}
		x = noteX + 40;
	}
	// (room for the clefs, which reach beyond the staff, and for ledger lines)
	const lowest = Math.max(...staves.map((s) => s.top + 4 * LINE_GAP + 22), ...notes.map((n) => n.y + 12));
	const highest = Math.min(staves[0]!.top - 18, ...notes.map((n) => n.y - 12));
	return { width: Math.max(x + 6, 120), minY: highest, height: lowest - highest, staves, signature, time, notes };
}
