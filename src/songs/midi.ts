/**
 * Songs as Standard MIDI Files (.mid), to share with other music programs and back.
 *
 * Export: format 1, a first track with the title, tempo and time signature, then one track per note
 * color used, named after the color and on its own channel (colors 0–7 → channels 1–8, never the
 * drums' 10). 480 ticks per quarter note (the song's ticks × 20). Importing such a file gives the
 * same song back.
 *
 * Import: any format 0 or 1 file (format 2 is read as if 1). Notes are rounded to the song's ticks
 * (PPQ: a 96th note); drums (channel 10) and keys outside the piano are left out; each track and
 * channel with notes gets a color (a file from Clavile gets its own colors back, by the tracks'
 * names). One tempo and time signature: the first ones (MIDI's defaults without: 120 and 4/4).
 * Platform-free, like `src/core`.
 */
import type { TimeSignature } from '../music/rhythm';
import {
	COLOR_COUNT, COLOR_NAMES, DEFAULT_METER, HIGHEST_KEY, LOWEST_KEY, MAX_NOTES, MAX_TEMPO, MAX_TITLE, MIN_TEMPO, PPQ,
	compareNotes, isMeter, maxTick, type SongNote,
} from './song';

/** What a song file holds */
export interface MidiSong {
	readonly title: string;
	readonly tempo: number;
	readonly meter: TimeSignature;
	readonly notes: readonly SongNote[];
}

/** A song read from a file, and what didn't fit in it */
export interface MidiImport extends MidiSong {
	/** Notes left out: drums, keys outside the piano, past the song's limits */
	readonly skipped: { readonly drums: number; readonly outOfRange: number; readonly overLimit: number };
	/** The file changes the tempo during the song (only the first is kept) */
	readonly tempoChanges: boolean;
	/** The file changes the time signature during the song, or has one a song can't have */
	readonly meterChanges: boolean;
}

/** A file that isn't a MIDI file, is damaged, or has nothing to play */
export class MidiError extends Error {}

/** Ticks per quarter note in exported files */
const FILE_PPQ = 480;
const SCALE = FILE_PPQ / PPQ;
/** MIDI's channel 10 (counted from 0): drums */
const DRUMS = 9;
/** MIDI's defaults when a file doesn't say */
const MIDI_TEMPO = 120;
const VELOCITY = 80;

// ------------------------------------------------------------------------------------ writing

class Writer {
	readonly bytes: number[] = [];
	u8(...values: number[]) {
		for (const v of values) this.bytes.push(v & 0xff);
	}
	u16(v: number) {
		this.u8(v >> 8, v);
	}
	u32(v: number) {
		this.u8(v >>> 24, v >> 16, v >> 8, v);
	}
	ascii(text: string) {
		for (const c of text) this.u8(c.charCodeAt(0));
	}
	/** A variable-length quantity: 7 bits per byte, the high bit set on all but the last */
	vlq(v: number) {
		const groups = [v & 0x7f];
		while ((v >>>= 7) > 0) groups.unshift((v & 0x7f) | 0x80);
		this.u8(...groups);
	}
	chunk(type: string, body: number[]) {
		this.ascii(type);
		this.u32(body.length);
		for (const b of body) this.bytes.push(b);
	}
}

interface TrackEvent {
	readonly time: number;
	/** Note-offs before note-ons at the same time, so a key struck again sounds again */
	readonly order: number;
	readonly data: readonly number[];
}

function trackBody(events: TrackEvent[]): number[] {
	const sorted = events.slice().sort((a, b) => a.time - b.time || a.order - b.order);
	const w = new Writer();
	let time = 0;
	for (const e of sorted) {
		w.vlq(e.time - time);
		w.u8(...e.data);
		time = e.time;
	}
	w.vlq(0);
	w.u8(0xff, 0x2f, 0x00); // end of track
	return w.bytes;
}

function meta(type: number, data: readonly number[]): number[] {
	const w = new Writer();
	w.u8(0xff, type);
	w.vlq(data.length);
	w.u8(...data);
	return w.bytes;
}

/** Text as UTF-8 bytes (platform-free: no TextEncoder in `src/songs`) */
function utf8(text: string): number[] {
	const out: number[] = [];
	for (const c of text) {
		const p = c.codePointAt(0)!;
		if (p < 0x80) out.push(p);
		else if (p < 0x800) out.push(0xc0 | (p >> 6), 0x80 | (p & 0x3f));
		else if (p < 0x10000) out.push(0xe0 | (p >> 12), 0x80 | ((p >> 6) & 0x3f), 0x80 | (p & 0x3f));
		else out.push(0xf0 | (p >> 18), 0x80 | ((p >> 12) & 0x3f), 0x80 | ((p >> 6) & 0x3f), 0x80 | (p & 0x3f));
	}
	return out;
}

/** UTF-8 bytes as text; a byte that isn't UTF-8 is read as Latin-1 (older files' names) */
function fromUtf8(bytes: Uint8Array): string {
	let text = '';
	for (let i = 0; i < bytes.length; ) {
		const b = bytes[i]!;
		const size = b >= 0xf0 && b < 0xf8 ? 4 : b >= 0xe0 ? 3 : b >= 0xc2 && b < 0xe0 ? 2 : 1;
		const rest = bytes.subarray(i + 1, i + size);
		if (size > 1 && rest.length === size - 1 && rest.every((r) => (r & 0xc0) === 0x80)) {
			let p = b & (0xff >> (size + 1));
			for (const r of rest) p = (p << 6) | (r & 0x3f);
			text += String.fromCodePoint(p);
			i += size;
		} else {
			text += String.fromCharCode(b);
			i++;
		}
	}
	return text;
}

/** The song as a Standard MIDI File */
export function songToMidi(song: MidiSong): Uint8Array {
	const colors = [...new Set(song.notes.map((n) => n.color))].sort((a, b) => a - b);
	const w = new Writer();
	w.chunk('MThd', (() => {
		const h = new Writer();
		h.u16(1);
		h.u16(1 + colors.length);
		h.u16(FILE_PPQ);
		return h.bytes;
	})());

	const { top, bottom } = song.meter;
	const microseconds = Math.round(60_000_000 / song.tempo);
	const conductor: TrackEvent[] = [
		{ time: 0, order: 0, data: meta(0x58, [top, Math.log2(bottom), (24 * 4) / bottom, 8]) },
		{ time: 0, order: 0, data: meta(0x51, [(microseconds >> 16) & 0xff, (microseconds >> 8) & 0xff, microseconds & 0xff]) },
	];
	if (song.title) conductor.unshift({ time: 0, order: 0, data: meta(0x03, utf8(song.title)) });
	w.chunk('MTrk', trackBody(conductor));

	for (const color of colors) {
		const channel = color; // 0–7: never the drums
		const events: TrackEvent[] = [{ time: 0, order: 0, data: meta(0x03, utf8(COLOR_NAMES[color]!)) }];
		for (const n of song.notes) {
			if (n.color !== color) continue;
			events.push({ time: n.start * SCALE, order: 2, data: [0x90 | channel, n.key, VELOCITY] });
			events.push({ time: (n.start + n.length) * SCALE, order: 1, data: [0x80 | channel, n.key, 64] });
		}
		w.chunk('MTrk', trackBody(events));
	}
	return new Uint8Array(w.bytes);
}

// ------------------------------------------------------------------------------------ reading

const DAMAGED = 'This MIDI file is damaged or incomplete.';

class Reader {
	pos = 0;
	constructor(
		readonly bytes: Uint8Array,
		readonly end = bytes.length,
	) {}
	get done() {
		return this.pos >= this.end;
	}
	u8(): number {
		if (this.pos >= this.end) throw new MidiError(DAMAGED);
		return this.bytes[this.pos++]!;
	}
	u16(): number {
		return (this.u8() << 8) | this.u8();
	}
	u32(): number {
		return ((this.u8() << 24) | (this.u8() << 16) | (this.u8() << 8) | this.u8()) >>> 0;
	}
	ascii(length: number): string {
		let s = '';
		for (let i = 0; i < length; i++) s += String.fromCharCode(this.u8());
		return s;
	}
	vlq(): number {
		let v = 0;
		for (let i = 0; i < 4; i++) {
			const b = this.u8();
			v = v * 128 + (b & 0x7f);
			if (!(b & 0x80)) return v;
		}
		throw new MidiError(DAMAGED);
	}
	take(length: number): Uint8Array {
		if (this.pos + length > this.end) throw new MidiError(DAMAGED);
		const part = this.bytes.subarray(this.pos, this.pos + length);
		this.pos += length;
		return part;
	}
}

interface RawNote {
	readonly key: number;
	/** In the file's ticks */
	readonly start: number;
	readonly end: number;
	/** Which track and channel it came from: `track * 16 + channel` */
	readonly voice: number;
	readonly drums: boolean;
}

interface Track {
	name: string | null;
	readonly notes: RawNote[];
	readonly tempos: { time: number; microseconds: number }[];
	readonly meters: { time: number; top: number; bottom: number }[];
}

function readTrack(r: Reader, index: number): Track {
	const track: Track = { name: null, notes: [], tempos: [], meters: [] };
	/** Notes sounding, by `channel * 128 + key`: their starts, the first struck first */
	const open = new Map<number, number[]>();
	let time = 0;
	let status = 0;
	const close = (channel: number, key: number, at: number) => {
		const starts = open.get(channel * 128 + key);
		const start = starts?.shift();
		if (start === undefined) return;
		track.notes.push({ key, start, end: at, voice: index * 16 + channel, drums: channel === DRUMS });
	};
	while (!r.done) {
		time += r.vlq();
		let byte = r.u8();
		if (byte < 0x80) {
			// running status: the byte is the first data byte
			if (status === 0) throw new MidiError(DAMAGED);
			r.pos--;
			byte = status;
		}
		if (byte === 0xff) {
			const type = r.u8();
			const data = r.take(r.vlq());
			if (type === 0x2f) break;
			if (type === 0x03 && track.name === null) track.name = fromUtf8(data).trim();
			if (type === 0x51 && data.length >= 3) track.tempos.push({ time, microseconds: (data[0]! << 16) | (data[1]! << 8) | data[2]! });
			if (type === 0x58 && data.length >= 2) track.meters.push({ time, top: data[0]!, bottom: 2 ** data[1]! });
			continue;
		}
		if (byte === 0xf0 || byte === 0xf7) {
			r.take(r.vlq()); // system exclusive
			continue;
		}
		if (byte >= 0xf0) throw new MidiError(DAMAGED);
		status = byte;
		const kind = byte & 0xf0;
		const channel = byte & 0x0f;
		const a = r.u8();
		const b = kind === 0xc0 || kind === 0xd0 ? 0 : r.u8();
		if (kind === 0x90 && b > 0) {
			const k = channel * 128 + a;
			open.set(k, [...(open.get(k) ?? []), time]);
		} else if (kind === 0x80 || kind === 0x90) {
			close(channel, a, time);
		}
	}
	// notes never released end with the track
	for (const [k, starts] of open) for (const _ of starts) close(Math.floor(k / 128), k % 128, time);
	return track;
}

/** The title from the file name: without the extension */
function titleFromFileName(fileName: string): string {
	return fileName.replace(/\.(mid|midi|smf|kar)$/i, '').trim();
}

/** Reads a Standard MIDI File as a song. Throws a `MidiError` if it can't. */
export function midiToSong(bytes: Uint8Array, fileName: string): MidiImport {
	const r = new Reader(bytes);
	// (a RIFF wrapper, .rmi, has the same file inside: look for its header)
	let headerAt = -1;
	for (let i = 0; i + 4 <= Math.min(bytes.length, 64); i++) {
		if (bytes[i] === 0x4d && bytes[i + 1] === 0x54 && bytes[i + 2] === 0x68 && bytes[i + 3] === 0x64) {
			headerAt = i;
			break;
		}
	}
	if (headerAt === -1) throw new MidiError('This isn’t a MIDI file.');
	r.pos = headerAt + 4;
	const headerLength = r.u32();
	const header = new Reader(r.bytes, r.pos + headerLength);
	header.pos = r.pos;
	header.u16(); // format: 0, 1 or 2 (2 read as 1)
	const trackCount = header.u16();
	const division = header.u16();
	if (division & 0x8000) throw new MidiError('This MIDI file counts time in frames (SMPTE), which isn’t supported.');
	if (division === 0) throw new MidiError(DAMAGED);
	r.pos += headerLength;

	const tracks: Track[] = [];
	while (tracks.length < trackCount && r.pos + 8 <= bytes.length) {
		const type = r.ascii(4);
		const length = r.u32();
		const body = new Reader(bytes, Math.min(r.pos + length, bytes.length));
		body.pos = r.pos;
		r.pos = body.end;
		if (type === 'MTrk') tracks.push(readTrack(body, tracks.length));
	}
	if (!tracks.length) throw new MidiError(DAMAGED);

	// tempo and time signature: the first (usually in the first track), at the earliest time
	const tempos = tracks.flatMap((t) => t.tempos).sort((a, b) => a.time - b.time);
	const meters = tracks.flatMap((t) => t.meters).sort((a, b) => a.time - b.time);
	const firstTempo = tempos[0] ? 60_000_000 / tempos[0].microseconds : MIDI_TEMPO;
	const tempo = Math.min(MAX_TEMPO, Math.max(MIN_TEMPO, Math.round(firstTempo)));
	const tempoChanges = tempos.some((t) => t.microseconds !== tempos[0]!.microseconds);
	const fileMeter = meters[0] ? { top: meters[0].top, bottom: meters[0].bottom } : DEFAULT_METER;
	const meter = isMeter(fileMeter) ? fileMeter : DEFAULT_METER;
	const meterChanges = meter !== fileMeter || meters.some((m) => m.top !== meters[0]!.top || m.bottom !== meters[0]!.bottom);

	// a color per track and channel with notes: by its name if it's a color's (a file from Clavile), else in order
	const all = tracks.flatMap((t) => t.notes);
	const voices = [...new Set(all.filter((n) => !n.drums).map((n) => n.voice))].sort((a, b) => a - b);
	const named = voices.map((v) => COLOR_NAMES.indexOf(tracks[Math.floor(v / 16)]!.name ?? ''));
	const byName = named.every((c) => c >= 0) && new Set(named).size === named.length;
	const colorOf = new Map(voices.map((v, i) => [v, byName ? named[i]! : i % COLOR_COUNT]));

	const toTicks = (fileTicks: number) => Math.round((fileTicks * PPQ) / division);
	const limit = maxTick(meter);
	const skipped = { drums: 0, outOfRange: 0, overLimit: 0 };
	let notes: SongNote[] = [];
	for (const n of all) {
		if (n.drums) {
			skipped.drums++;
			continue;
		}
		if (n.key < LOWEST_KEY || n.key > HIGHEST_KEY) {
			skipped.outOfRange++;
			continue;
		}
		const start = toTicks(n.start);
		const length = Math.max(1, toTicks(n.end) - start);
		if (start + length > limit) {
			skipped.overLimit++;
			continue;
		}
		notes.push({ key: n.key, start, length, color: colorOf.get(n.voice)! });
	}
	notes.sort(compareNotes);
	if (notes.length > MAX_NOTES) {
		skipped.overLimit += notes.length - MAX_NOTES;
		notes = notes.slice(0, MAX_NOTES);
	}
	if (!notes.length) throw new MidiError(skipped.drums ? 'This MIDI file has only drums: nothing to play on a piano.' : 'This MIDI file has no notes.');

	// the title: the first track's name (unless it's a color's, a track of notes), else the file's name
	const first = tracks[0]!.name;
	const title = (first && !COLOR_NAMES.includes(first) ? first : titleFromFileName(fileName)).slice(0, MAX_TITLE).trim();
	return { title, tempo, meter, notes, skipped, tempoChanges, meterChanges };
}

/** A file name for the song's MIDI file: its title without characters file systems refuse */
export function midiFileName(title: string): string {
	const name = title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '');
	return `${name || 'Untitled song'}.mid`;
}
