/**
 * How each song is practiced on this device (speed, loop, count-in, metronome, colors not played
 * or not shown), remembered so practice goes on where it stopped: a convenience in localStorage,
 * not part of the data (another device has its own). The editor shares the colors' settings.
 * Unavailable storage: the defaults.
 */
import { MAX_SPEED, MIN_SPEED, type Loop } from './player.svelte';

const KEY = 'clavile-play-v1';

export interface PlayPrefs {
	readonly speed: number;
	readonly loop: Loop | null;
	readonly countIn: boolean;
	readonly metronome: boolean;
	readonly speedUp: boolean;
	/** Colors not played by the app */
	readonly muted: readonly number[];
	/** Colors not shown */
	readonly hidden: readonly number[];
}

export const DEFAULT_PREFS: PlayPrefs = { speed: 1, loop: null, countIn: true, metronome: false, speedUp: false, muted: [], hidden: [] };

function all(): Record<string, Partial<PlayPrefs>> {
	try {
		const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
		return stored && typeof stored === 'object' ? (stored as Record<string, Partial<PlayPrefs>>) : {};
	} catch {
		return {};
	}
}

const isNumbers = (v: unknown): v is number[] => Array.isArray(v) && v.every((x) => Number.isInteger(x));

export function loadPrefs(songId: string): PlayPrefs {
	const p = all()[songId] ?? {};
	const loop = p.loop && Number.isFinite(p.loop.from) && Number.isFinite(p.loop.to) && p.loop.from < p.loop.to ? { from: p.loop.from, to: p.loop.to } : null;
	return {
		speed: typeof p.speed === 'number' && p.speed >= MIN_SPEED && p.speed <= MAX_SPEED ? p.speed : 1,
		loop,
		countIn: p.countIn !== false,
		metronome: p.metronome === true,
		speedUp: p.speedUp === true,
		muted: isNumbers(p.muted) ? p.muted : [],
		hidden: isNumbers(p.hidden) ? p.hidden : [],
	};
}

/** Saves the song's settings given; the others stay (the editor saves only the colors) */
export function savePrefs(songId: string, prefs: Partial<PlayPrefs>): void {
	try {
		localStorage.setItem(KEY, JSON.stringify({ ...all(), [songId]: { ...loadPrefs(songId), ...prefs } }));
	} catch {
		// (not remembered then)
	}
}
