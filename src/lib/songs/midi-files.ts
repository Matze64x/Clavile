/**
 * Songs as MIDI files on the device: exporting one (a download or the share sheet in the browser,
 * a save dialog in the desktop app) and choosing one to import in the desktop app (the browser uses
 * App's file input). The conversion is `songs/midi.ts`.
 */
import { DesktopFiles, fileNameOf, isDesktop, readFileBytes, saveFile, writeFileBytes } from 'keel/desktop';
import { midiFileName, songToMidi, type MidiImport, type MidiSong } from '../../songs/midi';

const MIDI_TYPE = 'audio/midi';
/** For the file input: iOS grays out files for a strict filter on some versions */
export const MIDI_ACCEPT = '.mid,.midi,audio/midi,audio/x-midi,audio/mid';

const midiFiles = new DesktopFiles({ fileTypeName: 'MIDI file', extensions: ['mid', 'midi'] });

/**
 * Hands the song to the user as a MIDI file. Returns false if canceled. In the browser it must be
 * called right from the click (no await before it), or the browser blocks the download or sharing.
 */
export async function exportMidi(song: MidiSong): Promise<boolean> {
	const bytes = songToMidi(song);
	const name = midiFileName(song.title);
	if (!isDesktop) return saveFile(bytes, name, MIDI_TYPE);
	const path = await midiFiles.chooseFileToSave('Export as a MIDI file', name);
	if (!path) return false;
	await writeFileBytes(path, bytes);
	return true;
}

/** The desktop app: lets the user choose a MIDI file; its name and content, or null if canceled */
export async function chooseMidi(): Promise<{ name: string; bytes: Uint8Array } | null> {
	const path = await midiFiles.chooseExistingFile('Import a MIDI file');
	return path ? { name: fileNameOf(path), bytes: await readFileBytes(path) } : null;
}

function count(n: number, one: string, many = `${one}s`): string {
	return `${n} ${n === 1 ? one : many}`;
}

/** What the import says after adding the song: what was left out or changed, if anything */
export function importReport(song: MidiImport, title: string): string {
	const parts = [`Imported “${title}”.`];
	const { drums, outOfRange, overLimit } = song.skipped;
	const left = [
		drums && count(drums, 'drum note'),
		outOfRange && `${count(outOfRange, 'note')} outside the piano`,
		overLimit && `${count(overLimit, 'note')} past a song’s limits`,
	].filter(Boolean);
	if (left.length) parts.push(`Left out: ${left.join(', ')}.`);
	if (song.tempoChanges) parts.push(`The tempo changes in the file: the song keeps the first (♩ = ${song.tempo}).`);
	if (song.meterChanges) parts.push(`Time signature: ${song.meter.top}/${song.meter.bottom} (the file changes it or has one a song can’t have).`);
	return parts.join(' ');
}
