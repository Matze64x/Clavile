/** The staff drawing's logic: which accidentals are written, where notes and signs go. */
import { describe, expect, it } from 'vitest';
import { layoutStaff } from '../../src/lib/staff/layout';

describe('staff layout', () => {
	it('writes only the accidentals the key signature and the bar don’t imply', () => {
		// one sharp (F♯): F♯ needs no sign, F needs a natural, a second F♯ in the same bar a sharp again
		const l = layoutStaff({ clef: 'treble', key: 1, notes: [['F#4'], ['F4'], ['F#4'], ['Bb4'], ['Bb4']] });
		expect(l.notes.map((n) => n.accidental)).toEqual([null, 0, 1, -1, null]);
		expect(l.signature).toHaveLength(1);
	});

	it('puts middle C and up on the treble staff of a grand staff, lower notes on the bass', () => {
		const l = layoutStaff({ clef: 'grand', notes: [['C4'], ['B3']] });
		const [c4, b3] = l.notes;
		expect(c4!.y).toBeLessThan(l.staves[1]!.top);
		expect(b3!.y).toBeLessThan(l.staves[1]!.top);
		// C4: one ledger line below the treble staff; B3: just above the bass staff, no ledger line
		expect(c4!.ledgers).toHaveLength(1);
		expect(b3!.ledgers).toHaveLength(0);
	});

	it('draws ledger lines for notes far outside the staff', () => {
		expect(layoutStaff({ clef: 'treble', notes: [['C6']] }).notes[0]!.ledgers).toHaveLength(2);
		expect(layoutStaff({ clef: 'bass', notes: [['C2']] }).notes[0]!.ledgers).toHaveLength(2);
	});

	it('keeps close accidentals in a chord apart, and shifts a second’s upper note', () => {
		const [low, high] = layoutStaff({ clef: 'treble', notes: [['Bb3', 'Cb4']] }).notes;
		expect(low!.accidentalX).not.toBe(high!.accidentalX);
		expect(high!.shifted).toBe(true);
	});
});
