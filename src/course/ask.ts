/**
 * Helpers that write questions: lessons and drills describe what to ask in music terms (notes as
 * text, scales, chords) and get the stored form (keys as MIDI numbers).
 */
import { midiOf, n, pitchClass, spellingName, type Midi, type Note, type Spelling } from '../music/notes';
import type { Random } from './random';
import type { Display, Question } from './quiz';

type Extra = Display & { readonly explain: string };

const keyOf = (x: Note | string): Midi => midiOf(typeof x === 'string' ? n(x) : x);

/** Play one key (exactly that one, or with `anyOctave` the note in any octave) */
export function playKey(prompt: string, target: Note | string, extra: Extra & { anyOctave?: boolean }): Question {
	const { anyOctave = false, ...rest } = extra;
	return { prompt, answer: { type: 'key', key: keyOf(target), anyOctave }, ...rest };
}

/** Play keys one after another (a scale, a melody) */
export function playKeys(prompt: string, targets: readonly (Note | string)[], extra: Extra & { anyOctave?: boolean }): Question {
	const { anyOctave = false, ...rest } = extra;
	return { prompt, answer: { type: 'keys', keys: targets.map(keyOf), anyOctave }, ...rest };
}

/** Play keys together: the notes' pitch classes in any octave; with `bass`, its note must be lowest */
export function playChord(prompt: string, notes: readonly (Note | string)[], extra: Extra & { bass?: boolean }): Question {
	const { bass = false, ...rest } = extra;
	const spelled = notes.map((x) => (typeof x === 'string' ? n(x) : x));
	const pcs = [...new Set(spelled.map(pitchClass))];
	return { prompt, answer: { type: 'chord', pcs, bass: bass ? pitchClass(spelled[0]!) : null, keys: spelled.map(midiOf) }, ...rest };
}

/**
 * Choose the right option. The options are shuffled when a `random` is given (drills); lessons
 * keep their order. Options must differ (exactly one is right).
 */
export function choose(prompt: string, right: string, wrong: readonly string[], extra: Extra, random?: Random): Question {
	const others = [...new Set(wrong)].filter((w) => w !== right);
	const options = random ? random.shuffle([right, ...others]) : [right, ...others];
	if (options.length < 2) throw new Error(`Only one option: ${prompt}`);
	return { prompt, answer: { type: 'choice', options, correct: options.indexOf(right) }, ...extra };
}

/** Like `choose`, with the options in a fixed order (e.g. numbers, or Higher / Lower) */
export function chooseInOrder(prompt: string, options: readonly string[], right: string, extra: Extra): Question {
	const correct = options.indexOf(right);
	if (correct < 0 || new Set(options).size !== options.length) throw new Error(`Bad options: ${prompt}`);
	return { prompt, answer: { type: 'choice', options, correct }, ...extra };
}

/** `count` items from `items` (no repeats while there are enough), each made by `make` */
export function rounds<T>(random: Random, items: readonly T[], count: number, make: (item: T, i: number) => Question): Question[] {
	const out: Question[] = [];
	let pool: T[] = [];
	for (let i = 0; i < count; i++) {
		if (!pool.length) pool = random.shuffle([...items]);
		out.push(make(pool.pop()!, i));
	}
	return out;
}

/** Wrong options picked at random from candidates (never the right one) */
export function distractors(random: Random, right: string, candidates: readonly string[], count: number): string[] {
	return random.shuffle([...new Set(candidates)].filter((c) => c !== right)).slice(0, count);
}

/**
 * A two-octave piano window (24 keys) holding `key`, starting at a C or F chosen at random, so the
 * key isn't always in the same place
 */
export function pianoWindow(random: Random, key: Midi): readonly [Midi, Midi] {
	const starts: Midi[] = [];
	for (let s = key - 23; s <= key; s++) if ((s % 12 === 0 || s % 12 === 5) && s >= 21 && s + 23 <= 108) starts.push(s);
	const start = starts.length ? random.pick(starts) : Math.max(21, Math.min(key - 12, 85));
	return [start, start + 23];
}

/**
 * Calls `make` (which picks random inputs) until it gives a question: some picks would need double
 * sharps or flats and give null. Throws after many tries, rather than hang on a generator bug.
 */
export function retry(make: () => Question | null): Question {
	for (let i = 0; i < 1000; i++) {
		const q = make();
		if (q) return q;
	}
	throw new Error('No question after 1000 tries');
}

/** Spelled notes as text: "C E♭ G" */
export function spelled(notes: readonly Spelling[]): string {
	return notes.map((x) => spellingName(x)).join(' ');
}

/** "a" or "an" before a word ("an augmented 4th", "an eighth note", "a major 3rd") */
export function withArticle(word: string): string {
	return `${/^(a|e|i|o|u|8|11|18)/i.test(word) ? 'an' : 'a'} ${word}`;
}
