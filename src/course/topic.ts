/**
 * A topic of the course (e.g. scales): its lessons and its practice drill. The catalog turns each
 * into a topic. Lessons are pages of explanation, some with a task to play or answer; the drill
 * makes a round of questions at a difficulty rank (1 = easiest).
 */
import type { Random } from './random';
import type { Display, Question } from './quiz';

export interface Page extends Display {
	/** Paragraphs; `**bold**` is shown bold */
	readonly text: readonly string[];
	/** To be answered before going on */
	readonly task?: Question;
}

export interface LessonDef {
	/** Unique within its topic, stable (completions are stored by it) */
	readonly id: string;
	readonly title: string;
	/** One line for the list */
	readonly summary: string;
	readonly pages: readonly Page[];
}

export interface DrillLevel {
	/** What it's worth (about its minutes); distinct, ascending */
	readonly points: number;
	/** What it asks, in a few words: "Black keys by name" */
	readonly text: string;
	/** The topic's lesson that teaches the last of what it asks: the course practices it after that one */
	readonly after: string;
	/** What its questions ask and how to answer them, in full (the drill's prompts are short symbols); `**bold**` is shown bold */
	readonly how: string;
}

/** The labels a topic's piano shows by default */
export type KeyLabels = 'none' | 'c' | 'all';

export interface TopicDef {
	readonly name: string;
	/** One line for the menu */
	readonly tagline: string;
	readonly lessons: readonly LessonDef[];
	/** The drill's levels by rank (the first is rank 1): by difficulty, not in the order they're taught */
	readonly levels: readonly DrillLevel[];
	/** A round at a rank: `ROUND_LENGTH` questions */
	drill(rank: number, random: Random): Question[];
	readonly labels: KeyLabels;
}
