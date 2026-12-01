/** Songs: the note model and the piano roll's editing functions. */
import { describe, expect, it } from 'vitest';
import { beatTicks, measureCount, measureTicks, normalizeNotes, PPQ, songEnd } from '../../src/songs/song';
import { moveNotes, notesIn, placeCopies, setLength, snap, snapDown, stretchNotes, withIds, withoutIds } from '../../src/songs/roll';
import { EXAMPLE_SONG } from '../../src/songs/example';
import { addSong, EMPTY_DATA, type UtcSeconds } from '../../src/core';

const note = (key: number, start: number, length = PPQ, color = 0) => ({ key, start, length, color });

describe('song', () => {
	it('measures and beats in ticks, simple and compound', () => {
		expect(measureTicks({ top: 4, bottom: 4 })).toBe(4 * PPQ);
		expect(measureTicks({ top: 6, bottom: 8 })).toBe(3 * PPQ);
		expect(beatTicks({ top: 6, bottom: 8 })).toBe(1.5 * PPQ);
		expect(beatTicks({ top: 2, bottom: 2 })).toBe(2 * PPQ);
		expect(measureCount([], { top: 4, bottom: 4 })).toBe(1);
		expect(measureCount([note(60, 4 * PPQ, 1)], { top: 4, bottom: 4 })).toBe(2);
		expect(songEnd([note(60, 0, 10), note(62, 5, 30)])).toBe(35);
	});

	it('normalizes notes: sorted, exact duplicates dropped', () => {
		expect(normalizeNotes([note(64, 24), note(60, 0), note(60, 0), note(60, 0, 12)])).toEqual([note(60, 0, 12), note(60, 0), note(64, 24)]);
	});

	it('the example song is valid data', () => {
		const { data } = addSong(EMPTY_DATA, EXAMPLE_SONG, 1_800_000_000 as UtcSeconds);
		expect(data.songs[0]!.notes.length).toBe(EXAMPLE_SONG.notes.length);
		expect(measureCount(data.songs[0]!.notes, EXAMPLE_SONG.meter)).toBe(8);
	});
});

describe('piano roll', () => {
	it('snaps to the grid', () => {
		expect(snap(14, 6)).toBe(12);
		expect(snap(15, 6)).toBe(18);
		expect(snapDown(17, 6)).toBe(12);
	});

	it('moves the chosen notes as far as they can go: not before the start, not off the piano', () => {
		const notes = withIds([note(60, 24), note(107, 48), note(40, 0)]);
		const ids = new Set([notes[0]!.id, notes[1]!.id]);
		const moved = moveNotes(notes, ids, -48, 5, 10_000);
		expect([moved.ticks, moved.keys]).toEqual([-24, 1]);
		expect(withoutIds(moved.notes)).toEqual([note(40, 0), note(61, 0), note(108, 24)]);
		expect(moveNotes(notes, new Set(), 10, 1, 10_000).ticks).toBe(0);
	});

	it('stretches, sets lengths, copies and finds notes', () => {
		const notes = withIds([note(60, 0, 24), note(62, 24, 6)]);
		const all = new Set(notes.map((n) => n.id));
		expect(withoutIds(stretchNotes(notes, all, -20, 6, 1000)).map((n) => n.length)).toEqual([6, 6]);
		expect(withoutIds(stretchNotes(notes, all, 1000, 6, 100)).map((n) => n.length)).toEqual([100, 76]);
		expect(withoutIds(setLength(notes, new Set([notes[1]!.id]), 12, 1000))[1]!.length).toBe(12);
		expect(withoutIds(placeCopies(withoutIds(notes), 96, 1000))).toEqual([note(60, 96, 24), note(62, 120, 6)]);
		expect(placeCopies(withoutIds(notes), 990, 1000).map((n) => [n.start, n.length])).toEqual([[990, 10]]);
		expect(notesIn(notes, 20, 30, 60, 61).map((n) => n.key)).toEqual([60]);
	});
});
