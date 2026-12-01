/**
 * Reading and writing the data as text: the format of exported and backup files, and of the data
 * devices send each other when they sync.
 *
 * {
 * 	"version": 2,
 * 	"preferences": {"dayStart": 240, "weekStart": 1, "edited": "2026-11-27T09:00:00Z"},
 * 	"settings": [
 * 		{"kind": "keyboard", "values": {"labels": "none"}, "edited": "2026-11-27T10:00:00Z"}
 * 	],
 * 	"rounds": [
 * 		{"id": "…", "kind": "scales", "level": 2, "questions": "[{\"prompt\": …}, …]", "progress": "…", "hints": 1, "started": "2026-11-27T10:00:00Z", "finished": null, "edited": "2026-11-27T10:05:12Z"}
 * 	],
 * 	"lessons": [
 * 		{"kind": "scales", "lesson": "major", "completed": "2026-11-27T11:00:00Z"}
 * 	],
 * 	"songs": [
 * 		{"id": "…", "title": "Ode to Joy", "tempo": 100, "meter": "4/4", "notes": [[64, 0, 24, 0], …], "created": "…", "edited": "…"}
 * 	]
 * }
 *
 * A song's notes are [key, start, length, color] (`songs/song.ts`). Version 1 (before songs) is read
 * too, as data without songs; it's written as version 2 (an older app reads that as "from a newer
 * version" instead of dropping the songs it doesn't know).
 *
 * One record per line, sorted, so the same data always gives the same text (also used to compare
 * data by hash when syncing) and files diff well. The parser accepts exactly what the edit
 * operations can produce, so loading never changes data by itself, with one exception: what the
 * catalog (`rounds/catalog.ts`) declares may change between app versions, so a setting it no longer
 * declares (or an option it no longer offers) and a lesson it no longer has are dropped with a
 * warning, and a setting it newly declares gets its default. Stored data then still loads.
 * Versions before 1 aren't read.
 */
import { topicInfo, isTopicKind, type TopicKind, type Level } from '../course/catalog';
import { isLevel, MAX_LEVEL } from '../course/levels';
import type { TimeSignature } from '../music/rhythm';
import { formatTimestamp, MAX_YEAR, MIN_YEAR, parseTimestamp, type UtcSeconds } from './dates';
import { parseId, type Id } from './ids';
import { isMeter, isSongNote, isTempo, MAX_NOTES, MAX_TITLE, normalizeNotes, type SongNote } from '../songs/song';
import {
	compareRounds,
	compareLessons,
	compareSettings,
	compareSongs,
	DAY_STARTS,
	DEFAULT_PREFERENCES,
	isCount,
	isDayStart,
	isWeekStart,
	lessonKey,
	MAX_COUNT,
	type ClavileData,
	type Round,
	type TopicSettings,
	type CompletedLesson,
	type Preferences,
	type Song,
} from './model';

export const FORMAT_VERSION = 2;
/** The version before songs, still read */
const FORMAT_WITHOUT_SONGS = 1;

export interface Issue {
	/** Location in the file, e.g. `rounds[3].elapsed` */
	readonly path: string;
	readonly message: string;
}

export type ParseResult =
	| { readonly ok: true; readonly data: ClavileData; readonly warnings: readonly Issue[] }
	| { readonly ok: false; readonly errors: readonly Issue[]; readonly warnings: readonly Issue[] };

const PREFERENCES_KEYS = ['dayStart', 'weekStart', 'edited'];
const SETTINGS_KEYS = ['kind', 'values', 'edited'];
const ROUND_KEYS = ['id', 'kind', 'level', 'questions', 'progress', 'hints', 'started', 'finished', 'edited'];
const LESSON_KEYS = ['kind', 'lesson', 'completed'];
const SONG_KEYS = ['id', 'title', 'tempo', 'meter', 'notes', 'created', 'edited'];
const TIMESTAMP_FORMAT = `timestamp (expected YYYY-MM-DDTHH:MM:SSZ, years ${MIN_YEAR}–${MAX_YEAR})`;

type JsonObject = { readonly [key: string]: unknown };

function isObject(value: unknown): value is JsonObject {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function join(path: string, key: string): string {
	return path ? `${path}.${key}` : key;
}

class Parser {
	readonly errors: Issue[] = [];
	readonly warnings: Issue[] = [];

	error(path: string, message: string): null {
		this.errors.push({ path, message });
		return null;
	}

	object(value: unknown, path: string, knownKeys: readonly string[]): JsonObject | null {
		if (!isObject(value)) return this.error(path, 'Must be an object');
		for (const key of Object.keys(value)) {
			if (!knownKeys.includes(key)) this.warnings.push({ path: join(path, key), message: 'Unknown key, it will be dropped on save' });
		}
		return value;
	}

	string(object: JsonObject, key: string, path: string): string | null {
		const value = object[key];
		if (typeof value === 'string') return value;
		return this.error(join(path, key), value === undefined ? 'Missing' : 'Must be a string');
	}

	count(object: JsonObject, key: string, path: string): number | null {
		const value = object[key];
		if (typeof value === 'number' && isCount(value)) return value;
		return this.error(join(path, key), value === undefined ? 'Missing' : `Must be a whole number from 0 to ${MAX_COUNT}`);
	}

	array(object: JsonObject, key: string, path: string): readonly unknown[] | null {
		const value = object[key];
		if (Array.isArray(value)) return value;
		return this.error(join(path, key), value === undefined ? 'Missing' : 'Must be an array');
	}

	timestamp(object: JsonObject, key: string, path: string): UtcSeconds | null {
		const text = this.string(object, key, path);
		if (text === null) return null;
		return parseTimestamp(text) ?? this.error(join(path, key), `Invalid ${TIMESTAMP_FORMAT}: "${text}"`);
	}

	preferences(value: unknown, path: string): Preferences | null {
		const object = this.object(value, path, PREFERENCES_KEYS);
		if (!object) return null;
		const { dayStart, weekStart } = object;
		const edited = object['edited'] === null ? null : this.timestamp(object, 'edited', path);
		if (!isDayStart(dayStart)) this.error(join(path, 'dayStart'), `Must be one of ${DAY_STARTS.join(', ')} (minutes after midnight)`);
		if (!isWeekStart(weekStart)) this.error(join(path, 'weekStart'), 'Must be 1 (Monday) or 7 (Sunday)');
		if (!isDayStart(dayStart) || !isWeekStart(weekStart) || (edited === null && object['edited'] !== null)) return null;
		if (edited === null && (dayStart !== DEFAULT_PREFERENCES.dayStart || weekStart !== DEFAULT_PREFERENCES.weekStart)) {
			return this.error(join(path, 'edited'), 'Must be a timestamp: the values aren’t the defaults');
		}
		return { dayStart, weekStart, edited };
	}

	kind(object: JsonObject, path: string): TopicKind | null {
		const text = this.string(object, 'kind', path);
		if (text === null) return null;
		return isTopicKind(text) ? text : this.error(join(path, 'kind'), `Unknown topic "${text}" (written by a newer version of Clavile?)`);
	}

	settings(value: unknown, path: string, seen: Set<TopicKind>): TopicSettings | null {
		const object = this.object(value, path, SETTINGS_KEYS);
		if (!object) return null;
		const kind = this.kind(object, path);
		const values = object['values'];
		const edited = this.timestamp(object, 'edited', path);
		if (kind === null || edited === null) return null;
		if (seen.has(kind)) return this.error(join(path, 'kind'), `Second settings for ${kind}`);
		seen.add(kind);
		if (!isObject(values)) return this.error(join(path, 'values'), 'Must be an object');
		// what the round declares now decides (see the header)
		const result: Record<string, string> = {};
		for (const def of topicInfo(kind).settings) {
			const v = values[def.key];
			const known = typeof v === 'string' && def.options.some((o) => o.value === v);
			if (v !== undefined && !known) this.warnings.push({ path: join(join(path, 'values'), def.key), message: `Unknown option ${JSON.stringify(v)}, the default is used` });
			result[def.key] = known ? v : def.default;
		}
		for (const key of Object.keys(values)) if (!(key in result)) this.warnings.push({ path: join(join(path, 'values'), key), message: 'Unknown setting, it will be dropped on save' });
		return { kind, values: result, edited };
	}

	lesson(value: unknown, path: string, seen: Set<string>): CompletedLesson | null {
		const object = this.object(value, path, LESSON_KEYS);
		if (!object) return null;
		const kind = this.kind(object, path);
		const lesson = this.string(object, 'lesson', path);
		const completed = this.timestamp(object, 'completed', path);
		if (kind === null || lesson === null || completed === null) return null;
		if (!topicInfo(kind).lessons.includes(lesson)) {
			this.warnings.push({ path: join(path, 'lesson'), message: `Unknown lesson "${lesson}", it will be dropped on save` });
			return null;
		}
		const key = lessonKey({ kind, lesson });
		if (seen.has(key)) return this.error(path, `Second entry for lesson ${key}`);
		seen.add(key);
		return { kind, lesson, completed };
	}

	/** A level (the points a round is worth) */
	level(value: unknown, path: string): Level | null {
		// (any points value: a round keeps the points it was made with when the table changes, and a
		// device with another app version may send values this one doesn't offer)
		if (isLevel(value)) return value;
		return this.error(path, `Must be a whole number of points from 1 to ${MAX_LEVEL}`);
	}

	song(value: unknown, path: string, seen: Set<Id>): Song | null {
		const errorsBefore = this.errors.length;
		const object = this.object(value, path, SONG_KEYS);
		if (!object) return null;
		const idText = this.string(object, 'id', path);
		const id = idText === null ? null : (parseId(idText) ?? this.error(join(path, 'id'), `Invalid id: "${idText}"`));
		const title = this.string(object, 'title', path);
		const { tempo } = object;
		const meterText = this.string(object, 'meter', path);
		const created = this.timestamp(object, 'created', path);
		const edited = this.timestamp(object, 'edited', path);
		const noteValues = this.array(object, 'notes', path);
		if (id !== null) {
			if (seen.has(id)) return this.error(join(path, 'id'), `Duplicate song id ${id}`);
			seen.add(id);
		}
		if (title !== null && (title !== title.trim() || title.length > MAX_TITLE)) this.error(join(path, 'title'), `Must be trimmed, at most ${MAX_TITLE} characters`);
		if (!isTempo(tempo)) this.error(join(path, 'tempo'), 'Must be a whole number of quarter notes per minute from 20 to 400');
		const meter = meterText === null ? null : parseMeter(meterText);
		if (meterText !== null && !meter) this.error(join(path, 'meter'), `Invalid time signature: "${meterText}"`);
		let notes: SongNote[] | null = null;
		if (noteValues !== null && meter) {
			if (noteValues.length > MAX_NOTES) this.error(join(path, 'notes'), `At most ${MAX_NOTES} notes`);
			notes = [];
			for (const [i, v] of noteValues.entries()) {
				const [key, start, length, color] = Array.isArray(v) && v.length === 4 ? (v as number[]) : [];
				const note = { key: key!, start: start!, length: length!, color: color! };
				if (!isSongNote(note, meter)) {
					this.error(join(path, `notes[${i}]`), 'Must be [key 21–108, start ≥ 0, length ≥ 1, color 0–7], within the song');
					notes = null;
					break;
				}
				notes.push(note);
			}
			if (notes && JSON.stringify(normalizeNotes(notes)) !== JSON.stringify(notes)) {
				this.error(join(path, 'notes'), 'Must be sorted by start, key, length and color, without duplicates');
				notes = null;
			}
		}
		if (id === null || title === null || !isTempo(tempo) || !meter || !notes || created === null || edited === null || this.errors.length > errorsBefore) return null;
		return { id, title, tempo, meter, notes, created, edited };
	}

	round(value: unknown, path: string, seen: Set<Id>): Round | null {
		const object = this.object(value, path, ROUND_KEYS);
		if (!object) return null;
		const idText = this.string(object, 'id', path);
		const id = idText === null ? null : (parseId(idText) ?? this.error(join(path, 'id'), `Invalid id: "${idText}"`));
		const kind = this.kind(object, path);
		const levelValue = object['level'];
		const questions = this.string(object, 'questions', path);
		const progress = this.string(object, 'progress', path);
		const hints = this.count(object, 'hints', path);
		const started = this.timestamp(object, 'started', path);
		const finished = object['finished'] === null ? null : this.timestamp(object, 'finished', path);
		const edited = this.timestamp(object, 'edited', path);
		if (id !== null) {
			if (seen.has(id)) return this.error(join(path, 'id'), `Duplicate round id ${id}`);
			seen.add(id);
		}
		if (kind === null) return null;
		const info = topicInfo(kind);
		const level = this.level(levelValue, join(path, 'level'));
		const validQuestions = questions !== null && info.isValidQuestions(questions);
		if (questions !== null && !validQuestions) this.error(join(path, 'questions'), `Not a valid ${info.name} questions`);
		const validProgress = validQuestions && progress !== null && info.isValidProgress(progress, questions);
		if (validQuestions && progress !== null && !validProgress) this.error(join(path, 'progress'), 'Not valid progress for this round');
		if (id === null || level === null || !validProgress || hints === null || started === null || edited === null) return null;
		if (finished === null && object['finished'] !== null) return null;
		return { id, kind, level, questions: questions!, progress: progress!, hints, started, finished, edited };
	}
}

/** Parses file content. Never throws for bad input: all problems are reported with their location. */
export function parseClavile(content: string): ParseResult {
	let root: unknown;
	try {
		// (a byte order mark, as some Windows editors write)
		root = JSON.parse(content.replace(/^﻿/, ''));
	} catch (e) {
		return { ok: false, errors: [{ path: '', message: `Not valid JSON: ${(e as Error).message}` }], warnings: [] };
	}
	const p = new Parser();
	const failed = (): ParseResult => ({ ok: false, errors: p.errors, warnings: p.warnings });
	if (!isObject(root)) {
		p.error('', 'The file must contain a JSON object');
		return failed();
	}
	const version = root['version'];
	if (version !== FORMAT_VERSION && version !== FORMAT_WITHOUT_SONGS) {
		p.error(
			'version',
			typeof version === 'number' && Number.isInteger(version) && version > FORMAT_VERSION
				? `The file was written by a newer version of Clavile (format ${version}). Update the app (restart it) to open it.`
				: `Unsupported version ${JSON.stringify(version)}, expected ${FORMAT_VERSION}`,
		);
		return failed();
	}
	p.object(root, '', version === FORMAT_WITHOUT_SONGS ? ['version', 'preferences', 'settings', 'rounds', 'lessons'] : ['version', 'preferences', 'settings', 'rounds', 'lessons', 'songs']);
	const preferences = p.preferences(root['preferences'], 'preferences');
	const kinds = new Set<TopicKind>();
	const settings = (p.array(root, 'settings', '') ?? []).map((value, i) => p.settings(value, `settings[${i}]`, kinds));
	const ids = new Set<Id>();
	const rounds = (p.array(root, 'rounds', '') ?? []).map((value, i) => p.round(value, `rounds[${i}]`, ids));
	const keys = new Set<string>();
	const lessons = (p.array(root, 'lessons', '') ?? []).map((value, i) => p.lesson(value, `lessons[${i}]`, keys));
	const songIds = new Set<Id>();
	const songs = version === FORMAT_WITHOUT_SONGS ? [] : (p.array(root, 'songs', '') ?? []).map((value, i) => p.song(value, `songs[${i}]`, songIds));
	if (p.errors.length > 0) return failed();
	const valid = <T>(items: (T | null)[]): T[] => items.filter((item) => item !== null);
	return {
		ok: true,
		data: { preferences: preferences!, settings: valid(settings).sort(compareSettings), rounds: valid(rounds).sort(compareRounds), lessons: valid(lessons).sort(compareLessons), songs: valid(songs).sort(compareSongs) },
		warnings: p.warnings,
	};
}

/** "3/4" -> {top: 3, bottom: 4} (null if not a time signature songs can have) */
export function parseMeter(text: string): TimeSignature | null {
	const match = /^([1-9]\d?)\/([1-9]\d?)$/.exec(text);
	const meter = match ? { top: Number(match[1]), bottom: Number(match[2]) } : null;
	return meter && isMeter(meter) ? meter : null;
}

// ------------------------------------------------------------------------------------- writing

/** A record on one line, with a space after colons and commas for readability */
function line(value: unknown): string {
	if (Array.isArray(value)) return `[${value.map(line).join(', ')}]`;
	if (isObject(value)) return `{${Object.entries(value).map(([k, v]) => `${JSON.stringify(k)}: ${line(v)}`).join(', ')}}`;
	return JSON.stringify(value);
}

// A record's line, computed once per record object (records are never changed): after a move,
// writing the data again only formats the round that changed
const roundLines = new WeakMap<Round, string>();

/** A round's line in the file (cached per record): storage keeps each round under its own key in this form */
export function roundToJson(g: Round): string {
	let text = roundLines.get(g);
	if (text === undefined) {
		text = line({
			id: g.id,
			kind: g.kind,
			level: g.level,
			questions: g.questions,
			progress: g.progress,
			hints: g.hints,
			started: formatTimestamp(g.started),
			finished: g.finished === null ? null : formatTimestamp(g.finished),
			edited: formatTimestamp(g.edited),
		});
		roundLines.set(g, text);
	}
	return text;
}

const songLines = new WeakMap<Song, string>();

/** A song's line in the file (cached per record, like rounds': the head is written on every answer) */
function songToJson(s: Song): string {
	let text = songLines.get(s);
	if (text === undefined) {
		text = line({
			id: s.id,
			title: s.title,
			tempo: s.tempo,
			meter: `${s.meter.top}/${s.meter.bottom}`,
			notes: s.notes.map((n) => [n.key, n.start, n.length, n.color]),
			created: formatTimestamp(s.created),
			edited: formatTimestamp(s.edited),
		});
		songLines.set(s, text);
	}
	return text;
}

function list(lines: readonly string[]): string {
	return lines.length === 0 ? '[]' : `[\n${lines.map((l) => `\t\t${l}`).join(',\n')}\n\t]`;
}

/** Serializes the data (sorted, so equal data gives equal text), with a final newline. */
export function serializeClavile(data: ClavileData): string {
	return withRounds(serializeWithoutRounds(data), [...data.rounds].sort(compareRounds).map(roundToJson));
}

const NO_ROUNDS = '\n\t"rounds": [],\n';

/** The file text without the rounds (`"rounds": []`): what storage keeps apart from the rounds' lines */
export function serializeWithoutRounds(data: ClavileData): string {
	const pr = data.preferences;
	const preferences = line({ dayStart: pr.dayStart, weekStart: pr.weekStart, edited: pr.edited === null ? null : formatTimestamp(pr.edited) });
	const settings = [...data.settings].sort(compareSettings).map((x) => line({ kind: x.kind, values: Object.fromEntries(Object.entries(x.values).sort()), edited: formatTimestamp(x.edited) }));
	const lessons = [...data.lessons].sort(compareLessons).map((l) => line({ kind: l.kind, lesson: l.lesson, completed: formatTimestamp(l.completed) }));
	const songs = [...data.songs].sort(compareSongs).map(songToJson);
	return `{\n\t"version": ${FORMAT_VERSION},\n\t"preferences": ${preferences},\n\t"settings": ${list(settings)},${NO_ROUNDS}\t"lessons": ${list(lessons)},\n\t"songs": ${list(songs)}\n}\n`;
}

/**
 * Puts rounds' lines (`roundToJson`) into text from `serializeWithoutRounds`. (Records are written on
 * one line, so the top-level empty rounds list is the only match.) Other text is returned as it is,
 * to be reported by the parser.
 */
export function withRounds(withoutRounds: string, roundLines: readonly string[]): string {
	return withoutRounds.replace(NO_ROUNDS, `\n\t"rounds": ${list(roundLines)},\n`);
}
