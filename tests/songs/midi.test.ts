/** Songs as MIDI files: written and read back unchanged, and files from other programs read sensibly. */
import { describe, expect, it } from 'vitest';
import { midiFileName, midiToSong, MidiError, songToMidi } from '../../src/songs/midi';
import { EXAMPLE_SONG } from '../../src/songs/example';
import { MAX_NOTES, normalizeNotes, PPQ } from '../../src/songs/song';

const note = (key: number, start: number, length = PPQ, color = 0) => ({ key, start, length, color });

/** A variable-length quantity */
function vlq(v: number): number[] {
	const out = [v & 0x7f];
	while ((v >>>= 7) > 0) out.unshift((v & 0x7f) | 0x80);
	return out;
}
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const u32 = (v: number) => [v >>> 24, (v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff];
function file(format: number, division: number, ...tracks: number[][]): Uint8Array {
	const header = [...ascii('MThd'), ...u32(6), 0, format, 0, tracks.length, division >> 8, division & 0xff];
	return new Uint8Array([...header, ...tracks.flatMap((t) => [...ascii('MTrk'), ...u32(t.length), ...t])]);
}
const END = [0x00, 0xff, 0x2f, 0x00];

describe('MIDI export and import', () => {
	it('a song comes back as it was: notes, colors, tempo, time signature and title', () => {
		const song = { title: 'Wiegenlied – für Anna', tempo: 72, meter: { top: 6, bottom: 8 }, notes: [note(60, 0, 36, 0), note(64, 0, 12, 3), note(64, 12, 1, 3), note(67, 13, 23, 7), note(21, 100, 5, 1), note(108, 100, 5, 1)] };
		const back = midiToSong(songToMidi(song), 'whatever.mid');
		expect(back).toMatchObject({ ...song, skipped: { drums: 0, outOfRange: 0, overLimit: 0 }, tempoChanges: false, meterChanges: false });
		const example = midiToSong(songToMidi(EXAMPLE_SONG), 'x.mid');
		expect(example.notes).toEqual(normalizeNotes(EXAMPLE_SONG.notes));
		expect(example.title).toBe(EXAMPLE_SONG.title);
	});

	it('a key struck again right away sounds again (the release comes first)', () => {
		const back = midiToSong(songToMidi({ title: '', tempo: 100, meter: { top: 4, bottom: 4 }, notes: [note(60, 0), note(60, PPQ), note(60, 2 * PPQ)] }), 'Repeat.mid');
		expect(back.notes).toEqual([note(60, 0), note(60, PPQ), note(60, 2 * PPQ)]);
		// no title: the file's name
		expect(back.title).toBe('Repeat');
	});

	it('titles in UTF-8 (any character), or Latin-1 from older programs', () => {
		const title = 'Für Elise – 🎹 ♩';
		expect(midiToSong(songToMidi({ title, tempo: 100, meter: { top: 4, bottom: 4 }, notes: [note(60, 0)] }), 'x.mid').title).toBe(title);
		const latin1 = [0x00, 0xff, 0x03, 0x04, ...ascii('Br'), 0xe4, ...ascii('m'), 0x00, 0x90, 60, 100, ...vlq(24), 0x80, 60, 0, 0x00, 0xff, 0x2f, 0x00];
		expect(midiToSong(file(1, 24, latin1), 'x.mid').title).toBe('Bräm');
	});

	it('a file from another program: format 0, running status, releases as note-on 0, drums, tempo changes', () => {
		// 96 ticks per quarter; two channels, a drum, a key below the piano; a tempo change later
		const track = [
			0x00, 0xff, 0x03, ...vlq(4), ...ascii('Song'),
			0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20, // 500000 µs: 120
			0x00, 0xff, 0x58, 0x04, 0x03, 0x02, 0x18, 0x08, // 3/4
			0x00, 0xc0, 0x00, // program change (one data byte)
			0x00, 0x90, 60, 100, // C4 on channel 1
			0x00, 64, 90, // E4, running status
			0x00, 0x91, 48, 70, // C3 on channel 2
			0x00, 0x99, 36, 100, // a kick drum
			0x00, 0x90, 12, 100, // C0: below the piano
			...vlq(96), 0x80, 60, 0, // C4 off after a quarter
			0x00, 0x90, 64, 0, // E4 off as note-on 0
			0x00, 12, 0, // running status off
			0x00, 0x89, 36, 0,
			...vlq(48), 0x81, 48, 0, // C3 off after a dotted quarter
			0x00, 0xff, 0x51, 0x03, 0x0f, 0x42, 0x40, // a slower tempo later
			0x00, 0xf0, 0x02, 0x7e, 0xf7, // sysex, skipped
			...END,
		];
		const song = midiToSong(file(0, 96, track), 'other.mid');
		expect(song.title).toBe('Song');
		expect(song.tempo).toBe(120);
		expect(song.meter).toEqual({ top: 3, bottom: 4 });
		expect(song.notes).toEqual([note(48, 0, 36, 1), note(60, 0, 24, 0), note(64, 0, 24, 0)]);
		expect(song.skipped).toEqual({ drums: 1, outOfRange: 1, overLimit: 0 });
		expect(song.tempoChanges).toBe(true);
	});

	it('times are rounded to the song’s ticks; a note never released ends with its track', () => {
		const track = [0x00, 0x90, 60, 100, ...vlq(7), 0x80, 60, 0, ...vlq(100), 0x90, 62, 100, ...vlq(480), 0xff, 0x2f, 0x00];
		const song = midiToSong(file(1, 480, track), 'a.mid');
		// 7 of 480 → 0.35 tick: at least 1
		expect(song.notes).toEqual([note(60, 0, 1), note(62, 5, 24)]);
		expect(song.tempo).toBe(120);
		expect(song.meter).toEqual({ top: 4, bottom: 4 });
	});

	it('tracks without color names get colors in order; a time signature a song can’t have becomes 4/4', () => {
		const t0 = [0x00, 0xff, 0x58, 0x04, 0x07, 0x05, 0x18, 0x08, ...END]; // 7/32
		const a = [0x00, 0xff, 0x03, 0x05, ...ascii('Piano'), 0x00, 0x90, 60, 100, ...vlq(24), 0x80, 60, 0, ...END];
		const b = [0x00, 0x90, 50, 100, ...vlq(24), 0x80, 50, 0, ...END];
		const song = midiToSong(file(1, 24, t0, a, b), 'Two hands.midi');
		expect(song.title).toBe('Two hands');
		expect(song.notes).toEqual([note(50, 0, 24, 1), note(60, 0, 24, 0)]);
		expect(song.meter).toEqual({ top: 4, bottom: 4 });
		expect(song.meterChanges).toBe(true);
	});

	it('limits: notes past the song’s length or count are left out', () => {
		const many = Array.from({ length: MAX_NOTES + 5 }, (_, i) => note(21 + (i % 88), Math.floor(i / 88) * 4, 4));
		const song = midiToSong(songToMidi({ title: 'Many', tempo: 100, meter: { top: 4, bottom: 4 }, notes: many }), 'm.mid');
		expect(song.notes).toHaveLength(MAX_NOTES);
		expect(song.skipped.overLimit).toBe(5);
	});

	it('refuses what isn’t a usable MIDI file', () => {
		expect(() => midiToSong(new TextEncoder().encode('{"version": 2}'), 'x.mid')).toThrow(new MidiError('This isn’t a MIDI file.'));
		expect(() => midiToSong(file(1, 0xe728, END), 'x.mid')).toThrow(/frames/);
		expect(() => midiToSong(file(1, 96, [0x00, 0x99, 36, 100, ...vlq(10), 0x89, 36, 0, ...END]), 'x.mid')).toThrow(/only drums/);
		expect(() => midiToSong(file(1, 96, END), 'x.mid')).toThrow(/no notes/);
		const whole = songToMidi(EXAMPLE_SONG);
		expect(() => midiToSong(whole.subarray(0, 30), 'x.mid')).toThrow(MidiError);
		// a cut-off file never throws anything but a MidiError
		for (let n = 0; n < whole.length; n += 7) {
			try {
				midiToSong(whole.subarray(0, n), 'x.mid');
			} catch (e) {
				expect(e).toBeInstanceOf(MidiError);
			}
		}
	});

	it('file names: the title without characters file systems refuse', () => {
		expect(midiFileName('Ode to Joy (example)')).toBe('Ode to Joy (example).mid');
		expect(midiFileName('AC/DC: Back in Black?')).toBe('AC DC Back in Black.mid');
		expect(midiFileName('  ')).toBe('Untitled song.mid');
		expect(midiFileName('..hidden')).toBe('hidden.mid');
	});
});
