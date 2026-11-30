/**
 * Questions: what drills and lessons ask, and how an answer is checked. A practice round is a list
 * of questions, stored as JSON text (the `questions` of its `Round` record); its progress is one sign per
 * answered question, `+` right at the first try and `-` otherwise (a mistake or a hint).
 *
 * Questions are answered on the piano (one key, keys in order, or a chord) or by choosing one of a
 * few options. What a question shows besides the piano (a staff, a rhythm, marked keys, a sound) is
 * data too, so the screens don't need to know the topics.
 */
import { playsChord } from '../music/chords';
import { mod, octaveOf, parseNote, type Midi } from '../music/notes';
import type { NoteValue, RhythmItem } from '../music/rhythm';

export type Answer =
	/** One key; with `anyOctave`, the same note in any octave counts */
	| { readonly type: 'key'; readonly key: Midi; readonly anyOctave: boolean }
	/** Keys one after another; with `anyOctave`, the first may be in any octave (the rest follow it) */
	| { readonly type: 'keys'; readonly keys: readonly Midi[]; readonly anyOctave: boolean }
	/** Keys held together, in any octave and order (doublings allowed); with `bass`, the lowest must be that pitch class. `keys` is one way to play it. */
	| { readonly type: 'chord'; readonly pcs: readonly number[]; readonly bass: number | null; readonly keys: readonly Midi[] }
	| { readonly type: 'choice'; readonly options: readonly string[]; readonly correct: number };

export interface StaffView {
	readonly clef: 'treble' | 'bass' | 'grand';
	/** Key signature: sharps > 0, flats < 0 */
	readonly key?: number;
	readonly time?: readonly [number, number];
	/** Notes left to right, as text ("F#4"); notes in one group are stacked (a chord) */
	readonly notes?: readonly (readonly string[])[];
}

export interface RhythmView {
	readonly time?: readonly [number, number];
	readonly items: readonly RhythmItem[];
}

/** What a question or a lesson page shows besides its text */
export interface Display {
	readonly staff?: StaffView;
	readonly rhythm?: RhythmView;
	/** Keys marked on the piano */
	readonly marks?: readonly Midi[];
	/** Played when shown (and on "Hear it"): groups of keys one after another, each group together */
	readonly sound?: Sound;
	/** The piano's lowest and highest key (else chosen to fit) */
	readonly range?: readonly [Midi, Midi];
	/** No piano (e.g. a rhythm question) */
	readonly noPiano?: boolean;
	/** Key names shown on the piano whatever the topic's setting (e.g. 'c' when octaves matter) */
	readonly labels?: 'none' | 'c' | 'all';
}

/** A sound: groups played one after another, the keys of a group together (a melody: groups of one) */
export interface Sound {
	readonly groups: readonly (readonly Midi[])[];
}

/** Keys one after another */
export function melody(keys: readonly Midi[]): Sound {
	return { groups: keys.map((k) => [k]) };
}

/** Keys together */
export function chordSound(keys: readonly Midi[]): Sound {
	return { groups: [keys] };
}

/** Chords one after another */
export function progression(...chords: (readonly Midi[])[]): Sound {
	return { groups: chords };
}

export interface Question extends Display {
	readonly prompt: string;
	readonly answer: Answer;
	/** Why the answer is right: shown after answering, and by a hint */
	readonly explain: string;
	/** In a review: the topic and level it comes from (unchecked: read it with care) */
	readonly source?: { readonly kind: string; readonly level: number };
}

export const ROUND_LENGTH = 10;

// ------------------------------------------------------------------------------- checking answers

export function isRightKey(answer: Extract<Answer, { type: 'key' }>, key: Midi): boolean {
	return answer.anyOctave ? mod(key - answer.key, 12) === 0 : key === answer.key;
}

export type SequenceState = 'wrong' | 'going' | 'done';

/** Keys played so far for a `keys` answer: still right (going), complete (done), or wrong */
export function sequenceState(answer: Extract<Answer, { type: 'keys' }>, played: readonly Midi[]): SequenceState {
	if (!played.length) return 'going';
	const shift = played[0]! - answer.keys[0]!;
	if (shift !== 0 && !(answer.anyOctave && mod(shift, 12) === 0)) return 'wrong';
	if (played.length > answer.keys.length) return 'wrong';
	for (let i = 0; i < played.length; i++) if (played[i] !== answer.keys[i]! + shift) return 'wrong';
	return played.length === answer.keys.length ? 'done' : 'going';
}

/** The key that should come next in a `keys` answer (in the octave the player started in) */
export function expectedKey(answer: Extract<Answer, { type: 'keys' }>, played: readonly Midi[]): Midi | null {
	const shift = played.length ? played[0]! - answer.keys[0]! : 0;
	const next = answer.keys[played.length];
	return next === undefined ? null : next + shift;
}

export function isRightChord(answer: Extract<Answer, { type: 'chord' }>, keys: readonly Midi[]): boolean {
	return playsChord(keys, answer.pcs, answer.bass);
}

/** The keys that show the answer on the piano (for a hint, or after a mistake) */
export function answerKeys(answer: Answer): readonly Midi[] {
	switch (answer.type) {
		case 'key':
			return [answer.key];
		case 'keys':
		case 'chord':
			return answer.keys;
		case 'choice':
			return [];
	}
}

/** Every key a question involves (to fit the piano around them) */
export function involvedKeys(q: Display & { answer?: Answer }): Midi[] {
	return [...(q.answer ? answerKeys(q.answer) : []), ...(q.marks ?? []), ...(q.sound?.groups.flat() ?? [])];
}

/** The piano shown: the question's range, else two octaves from the C below its lowest key, widened to fit */
export function pianoRange(q: Display & { answer?: Answer }): readonly [Midi, Midi] {
	if (q.range) return q.range;
	const keys = involvedKeys(q);
	if (!keys.length) return [60, 83];
	const low = 12 * (octaveOf(Math.min(...keys)) + 1);
	const high = Math.max(low + 23, 12 * (octaveOf(Math.max(...keys)) + 1) + 11);
	return [low, high];
}

// ------------------------------------------------------------------------------- text form

const isMidi = (v: unknown): v is Midi => typeof v === 'number' && Number.isInteger(v) && v >= 21 && v <= 108;
const isPc = (v: unknown): boolean => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 12;
const isString = (v: unknown): v is string => typeof v === 'string';
const isList = (v: unknown, item: (x: unknown) => boolean, min = 0): boolean => Array.isArray(v) && v.length >= min && v.every(item);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** A note with its octave, e.g. "F#4" */
const isNoteText = (v: unknown): boolean => isString(v) && /\d$/.test(v) && parseNote(v) !== null;
const NOTE_VALUES: readonly NoteValue[] = ['whole', 'half', 'quarter', 'eighth', 'sixteenth'];

function isTime(v: unknown): boolean {
	return isList(v, (x) => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 16) && (v as unknown[]).length === 2;
}

function isAnswer(v: unknown): boolean {
	if (!isObject(v)) return false;
	switch (v['type']) {
		case 'key':
			return isMidi(v['key']) && typeof v['anyOctave'] === 'boolean';
		case 'keys':
			return isList(v['keys'], isMidi, 1) && typeof v['anyOctave'] === 'boolean';
		case 'chord':
			return isList(v['pcs'], isPc, 1) && (v['bass'] === null || isPc(v['bass'])) && isList(v['keys'], isMidi, 1);
		case 'choice': {
			const options = v['options'];
			const correct = v['correct'];
			return isList(options, isString, 2) && typeof correct === 'number' && Number.isInteger(correct) && correct >= 0 && correct < (options as unknown[]).length;
		}
		default:
			return false;
	}
}

function isDisplay(v: Record<string, unknown>): boolean {
	const { staff, rhythm, marks, sound, range, noPiano, labels } = v;
	if (labels !== undefined && !['none', 'c', 'all'].includes(labels as string)) return false;
	if (staff !== undefined) {
		if (!isObject(staff) || !['treble', 'bass', 'grand'].includes(staff['clef'] as string)) return false;
		const key = staff['key'];
		if (key !== undefined && !(typeof key === 'number' && Number.isInteger(key) && Math.abs(key) <= 7)) return false;
		if (staff['time'] !== undefined && !isTime(staff['time'])) return false;
		if (staff['notes'] !== undefined && !isList(staff['notes'], (g) => isList(g, isNoteText, 1))) return false;
	}
	if (rhythm !== undefined) {
		if (!isObject(rhythm) || (rhythm['time'] !== undefined && !isTime(rhythm['time']))) return false;
		const items = (x: unknown) => isObject(x) && NOTE_VALUES.includes(x['value'] as NoteValue) && [undefined, true, false].includes(x['dotted'] as boolean) && [undefined, true, false].includes(x['rest'] as boolean);
		if (!isList(rhythm['items'], items, 1)) return false;
	}
	if (marks !== undefined && !isList(marks, isMidi)) return false;
	if (sound !== undefined && !(isObject(sound) && isList(sound['groups'], (g) => isList(g, isMidi, 1), 1))) return false;
	if (range !== undefined && !(isList(range, isMidi) && (range as number[]).length === 2 && (range as number[])[0]! < (range as number[])[1]!)) return false;
	return noPiano === undefined || typeof noPiano === 'boolean';
}

export function isQuestion(v: unknown): v is Question {
	return isObject(v) && isString(v['prompt']) && isString(v['explain']) && isAnswer(v['answer']) && isDisplay(v);
}

/** A round's questions from their stored text (a JSON list); null if it isn't one */
export function parseQuestions(text: string): readonly Question[] | null {
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch {
		return null;
	}
	return isList(value, isQuestion, 1) ? (value as Question[]) : null;
}

export function serializeQuestions(questions: readonly Question[]): string {
	return JSON.stringify(questions);
}

/** Progress: `+`/`-` per question answered so far */
export function isValidProgress(progress: string, questions: readonly Question[]): boolean {
	return /^[+-]*$/.test(progress) && progress.length <= questions.length;
}

export function isComplete(progress: string, questions: readonly Question[]): boolean {
	return progress.length === questions.length;
}

export function rightFirstTime(progress: string): number {
	return [...progress].filter((c) => c === '+').length;
}
