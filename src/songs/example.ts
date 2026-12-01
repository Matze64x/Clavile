/**
 * The example song offered while there are none: the start of Beethoven's "Ode to Joy" (public
 * domain), the melody in gold over a bass line in blue, to show colors and to try playing along.
 */
import { PPQ, type SongNote } from './song';

const Q = PPQ;
const MELODY: readonly (readonly [key: number, quarters: number])[] = [
	[64, 1], [64, 1], [65, 1], [67, 1], [67, 1], [65, 1], [64, 1], [62, 1],
	[60, 1], [60, 1], [62, 1], [64, 1], [64, 1.5], [62, 0.5], [62, 2],
	[64, 1], [64, 1], [65, 1], [67, 1], [67, 1], [65, 1], [64, 1], [62, 1],
	[60, 1], [60, 1], [62, 1], [64, 1], [62, 1.5], [60, 0.5], [60, 2],
];
/** One bass note per measure (the last measure two) */
const BASS: readonly (readonly [key: number, quarters: number])[] = [
	[48, 4], [43, 4], [48, 4], [43, 4], [48, 4], [43, 4], [48, 4], [43, 2], [48, 2],
];

function line(notes: readonly (readonly [number, number])[], color: number): SongNote[] {
	let start = 0;
	return notes.map(([key, quarters]) => {
		const note = { key, start, length: quarters * Q, color };
		start += quarters * Q;
		return note;
	});
}

export const EXAMPLE_SONG = {
	title: 'Ode to Joy (example)',
	tempo: 100,
	meter: { top: 4, bottom: 4 },
	notes: [...line(MELODY, 0), ...line(BASS, 1)],
};
