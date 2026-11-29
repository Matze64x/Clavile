/**
 * Which screens show each topic: a practice round, the topic's page, a lesson. All topics share
 * the same screens (they show questions and lessons as data); a topic with its own needs would get
 * its own here.
 */
import type { Component } from 'svelte';
import type { ClavileData, Game } from '../core';
import type { GameKind } from '../games/catalog';
import DrillGame from './course/DrillGame.svelte';
import LessonView from './course/LessonView.svelte';
import TopicLearn from './course/TopicLearn.svelte';
import type { Workspace } from './workspace.svelte';

export interface PlayProps {
	workspace: Workspace;
	game: Game;
	/** A new round is being made: "New" waits */
	starting: boolean;
	onexit: () => void;
	onnew: () => void;
	/** The same round again (offered once finished) */
	onagain: () => void;
}

export interface LearnProps {
	data: ClavileData;
	kind: GameKind;
	onexit: () => void;
	onlesson: (lesson: string) => void;
}

export interface LessonProps {
	workspace: Workspace;
	kind: GameKind;
	lesson: string;
	onexit: () => void;
	onnext: (() => void) | null;
}

export interface GameViews {
	readonly play: Component<PlayProps>;
	readonly learn: Component<LearnProps>;
	readonly lesson: Component<LessonProps>;
}

const COURSE_VIEWS: GameViews = { play: DrillGame, learn: TopicLearn, lesson: LessonView };

export const VIEWS: Readonly<Record<GameKind, GameViews>> = {
	keyboard: COURSE_VIEWS,
	reading: COURSE_VIEWS,
	rhythm: COURSE_VIEWS,
	scales: COURSE_VIEWS,
	keys: COURSE_VIEWS,
	intervals: COURSE_VIEWS,
	chords: COURSE_VIEWS,
	harmony: COURSE_VIEWS,
	modes: COURSE_VIEWS,
	ear: COURSE_VIEWS,
};
