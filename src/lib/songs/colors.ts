/**
 * The colors notes can have (`SongNote.color` indexes these): bright enough to read on the light
 * and the dark background alike, and far enough apart to tell hands or voices apart.
 */
import { COLOR_COUNT } from '../../songs/song';

export const NOTE_COLORS: readonly { readonly name: string; readonly value: string }[] = [
	{ name: 'Gold', value: '#d9a531' },
	{ name: 'Blue', value: '#4c8ee8' },
	{ name: 'Green', value: '#3fae66' },
	{ name: 'Red', value: '#e0574f' },
	{ name: 'Purple', value: '#a274ec' },
	{ name: 'Teal', value: '#26aeb0' },
	{ name: 'Orange', value: '#ee8a34' },
	{ name: 'Gray', value: '#999391' },
];

if (NOTE_COLORS.length !== COLOR_COUNT) throw new Error('A color for each note color');

export function noteColor(index: number): string {
	return NOTE_COLORS[index]?.value ?? NOTE_COLORS[0]!.value;
}
