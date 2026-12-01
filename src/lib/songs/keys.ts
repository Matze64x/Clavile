/**
 * Where keys are on the piano (`Piano.svelte`'s layout, as fractions of its width), so what's drawn
 * above it (falling notes) lines up with its keys: white keys share the width evenly, a black key is
 * 0.6 of a white one wide, centered on the line between the white keys around it.
 */
import { isBlackKey, type Midi } from '../../music/notes';

export interface KeyLayout {
	/** The first and last key shown (white keys) */
	readonly first: Midi;
	readonly last: Midi;
	readonly whites: number;
	/** Left edge and width of a key, as fractions of the piano's width */
	place(key: Midi): { readonly left: number; readonly width: number };
}

export function keyLayout(low: Midi, high: Midi): KeyLayout {
	const first = isBlackKey(low) ? low - 1 : low;
	const last = isBlackKey(high) ? high + 1 : high;
	const whiteIndex = new Map<Midi, number>();
	for (let k = first, i = 0; k <= last; k++) if (!isBlackKey(k)) whiteIndex.set(k, i++);
	const whites = whiteIndex.size;
	return {
		first,
		last,
		whites,
		place(key) {
			const white = whiteIndex.get(key);
			if (white !== undefined) return { left: white / whites, width: 1 / whites };
			// (black: the white keys below it end at the line it's centered on)
			const before = whiteIndex.get(key - 1)! + 1;
			return { left: (before - 0.3) / whites, width: 0.6 / whites };
		},
	};
}

/** The keys to show for a song: its range, widened to at least two octaves around its middle */
export function shownRange(range: { low: Midi; high: Midi } | null): { low: Midi; high: Midi } {
	if (!range) return { low: 48, high: 72 };
	let { low, high } = range;
	const missing = 24 - (high - low);
	if (missing > 0) {
		low -= Math.floor(missing / 2);
		high += Math.ceil(missing / 2);
	}
	return { low: Math.max(21, low), high: Math.min(108, high) };
}
