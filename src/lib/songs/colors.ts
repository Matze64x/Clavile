/**
 * The colors notes can have (`SongNote.color` indexes these): bright enough to read on the light
 * and the dark background alike, and far enough apart to tell hands or voices apart.
 */
import { COLOR_COUNT, COLOR_NAMES } from '../../songs/song';

export const NOTE_COLORS: readonly { readonly name: string; readonly value: string }[] = [
	{ name: COLOR_NAMES[0]!, value: '#d9a531' },
	{ name: COLOR_NAMES[1]!, value: '#4c8ee8' },
	{ name: COLOR_NAMES[2]!, value: '#3fae66' },
	{ name: COLOR_NAMES[3]!, value: '#e0574f' },
	{ name: COLOR_NAMES[4]!, value: '#a274ec' },
	{ name: COLOR_NAMES[5]!, value: '#26aeb0' },
	{ name: COLOR_NAMES[6]!, value: '#ee8a34' },
	{ name: COLOR_NAMES[7]!, value: '#999391' },
];

if (NOTE_COLORS.length !== COLOR_COUNT || COLOR_NAMES.length !== COLOR_COUNT) throw new Error('A color for each note color');

export function noteColor(index: number): string {
	return NOTE_COLORS[index]?.value ?? NOTE_COLORS[0]!.value;
}
