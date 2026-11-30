/**
 * Music signs as SVG path data, drawn with strokes in the staff's units (10 between lines). Kept
 * simple and clean rather than engraved: they read at a phone's sizes.
 */
import type { Accidental } from '../../music/notes';

/** The treble clef around (x, y) = its G line */
export function trebleClef(x: number, y: number): string {
	const p = (dx: number, dy: number) => `${x + dx},${y + dy}`;
	return [
		`M${p(3, 5)}`,
		`C${p(-5, 5)} ${p(-6, -6)} ${p(1, -8)}`,
		`C${p(10, -10)} ${p(13, 2)} ${p(5, 7)}`,
		`C${p(-5, 12)} ${p(-13, 3)} ${p(-10, -8)}`,
		`C${p(-7, -18)} ${p(4, -24)} ${p(7, -33)}`,
		`C${p(9, -40)} ${p(5, -46)} ${p(1, -42)}`,
		`C${p(-3, -38)} ${p(-1, -20)} ${p(2, 8)}`,
		`C${p(3, 17)} ${p(1, 23)} ${p(-4, 23)}`,
		`C${p(-8, 23)} ${p(-9, 17)} ${p(-5, 16)}`,
	].join(' ');
}

/** The bass clef around (x, y) = its F line (the dots sit either side of it) */
export function bassClef(x: number, y: number): string {
	const p = (dx: number, dy: number) => `${x + dx},${y + dy}`;
	return [`M${p(-6, 1)}`, `C${p(-8, -8)} ${p(4, -12)} ${p(9, -5)}`, `C${p(14, 3)} ${p(6, 16)} ${p(-8, 24)}`].join(' ');
}

/** A sharp, flat, natural or double sign centered at (x, y) */
export function accidentalPath(acc: Accidental, x: number, y: number): { thin: string; thick: string } {
	const p = (dx: number, dy: number) => `${x + dx},${y + dy}`;
	switch (acc) {
		case 1:
			return { thin: `M${p(-2, -11)}V${y + 10} M${p(2, -10)}V${y + 11}`, thick: `M${p(-5, -2)}L${p(5, -5)} M${p(-5, 5)}L${p(5, 2)}` };
		case -1:
			return { thin: `M${p(-3, -15)}V${y + 5} C${p(5, 1)} ${p(5, -6)} ${p(-3, -2)}`, thick: '' };
		case 0:
			return { thin: `M${p(-3, -11)}V${y + 4} M${p(3, -4)}V${y + 11}`, thick: `M${p(-3, -1)}L${p(3, -3)} M${p(-3, 5)}L${p(3, 3)}` };
		case 2:
			return { thin: '', thick: `M${p(-3.5, -3.5)}L${p(3.5, 3.5)} M${p(-3.5, 3.5)}L${p(3.5, -3.5)}` };
		case -2: {
			const flat = (dx: number) => `M${p(dx - 3, -15)}V${y + 5} C${p(dx + 5, 1)} ${p(dx + 5, -6)} ${p(dx - 3, -2)}`;
			return { thin: `${flat(-4)} ${flat(4)}`, thick: '' };
		}
	}
}
