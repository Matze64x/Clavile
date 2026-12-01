/**
 * Plays a song: its notes through the piano sound, a count-in and a metronome if wanted, at a
 * chosen speed, looping a range of measures if wanted. Shared by the editor (play from the cursor)
 * and the play-along screen.
 *
 * Timing (the usual Web Audio pattern): a timer every 25 ms schedules what falls in the next
 * 200 ms on the audio clock, so notes sound exactly on time however late the timer fires. The
 * position is an anchor (audio time ↔ tick) moving at the tempo; each loop adds an anchor, and the
 * screen asks `tickAt(now)` per frame (`tick`, updated per animation frame while playing).
 * Without sound (switched off, or no tap yet) the same runs on the page's clock, silently.
 */
import { beatTicks, measureTicks, secondsPerTick, songEnd, type SongNote } from '../../songs/song';
import type { TimeSignature } from '../../music/rhythm';
import { piano } from '../audio';

const LOOKAHEAD = 0.2;
/** The speeds offered, as parts of the song's tempo (down to a crawl, to work out a hard spot) */
export const MIN_SPEED = 0.05;
export const MAX_SPEED = 1.5;
const TIMER_MS = 25;

export interface PlayableSong {
	readonly tempo: number;
	readonly meter: TimeSignature;
	readonly notes: readonly SongNote[];
}

export interface Loop {
	/** Ticks; `from` < `to` */
	readonly from: number;
	readonly to: number;
}

interface Anchor {
	readonly time: number;
	readonly tick: number;
	/** Ticks per second from there */
	readonly rate: number;
}

export class SongPlayer {
	/** The position (ticks; negative during a count-in), updated per animation frame while playing */
	tick = $state(0);
	playing = $state(false);
	/** MIN_SPEED – MAX_SPEED of the song's tempo */
	speed = $state(1);
	/** Count one measure in before playing */
	countIn = $state(true);
	metronome = $state(false);
	/** Repeat this range (null: play to the end) */
	loop = $state.raw<Loop | null>(null);
	/** Faster by 5 % after each time round the loop, up to the song's tempo */
	speedUp = $state(false);
	/** Colors not played (the player plays them) */
	muted = $state.raw<ReadonlySet<number>>(new Set());
	/** Keys currently sounding, with their note's color (shown on the piano) */
	sounding = $state.raw<ReadonlyMap<number, number>>(new Map());

	#song: PlayableSong;
	#context: AudioContext | null = null;
	#anchors: Anchor[] = [];
	/** Ticks up to which events are scheduled */
	#scheduledTo = 0;
	/** Where playing started (after the count-in): no notes before it */
	#from = 0;
	#timer: ReturnType<typeof setInterval> | null = null;
	#frame = 0;
	#wakeLock: { release(): Promise<void> } | null = null;
	/** Called when the song played to its end (not looping) */
	onend: (() => void) | null = null;

	constructor(song: PlayableSong) {
		this.#song = song;
	}

	/** The song changed (edited): the next scheduled notes are the new ones */
	setSong(song: PlayableSong): void {
		const tempoChanged = song.tempo !== this.#song.tempo;
		this.#song = song;
		if (this.playing && tempoChanged) this.#reanchor(this.tickAt(this.#now()));
	}

	get song(): PlayableSong {
		return this.#song;
	}

	/** Ticks per second at the current speed */
	get #rate(): number {
		return 1 / secondsPerTick(this.#song.tempo) * this.speed;
	}

	#now(): number {
		return this.#context ? this.#context.currentTime : performance.now() / 1000;
	}

	/** The position at clock time `time` */
	tickAt(time: number): number {
		const anchor = this.#anchors.findLast((a) => a.time <= time) ?? this.#anchors[0];
		if (!anchor) return this.tick;
		return anchor.tick + (time - anchor.time) * anchor.rate;
	}

	/** Where the song ends: its last note's end (at least a measure) */
	get end(): number {
		return Math.max(songEnd(this.#song.notes), measureTicks(this.#song.meter));
	}

	play(): void {
		if (this.playing) return;
		// (the audio clock only once it runs: until then, e.g. while the browser is still starting
		// it, or never where there's no audio device, the page's clock, silently)
		const context = piano.start();
		this.#context = context?.state === 'running' ? context : null;
		if (context && !this.#context) {
			void context.resume().then(() => {
				if (!this.playing || this.#context || context.state !== 'running') return;
				const tick = this.tickAt(this.#now());
				this.#context = context;
				this.#reanchor(tick);
			}).catch(() => {});
		}
		let from = this.tick;
		const loop = this.loop;
		if (loop && (from < loop.from || from >= loop.to)) from = loop.from;
		if (!loop && from >= this.end) from = 0;
		this.#from = Math.max(0, from);
		const countIn = this.countIn ? measureTicks(this.#song.meter) : 0;
		this.playing = true;
		const start = this.#now() + 0.06;
		this.#anchors = [{ time: start, tick: this.#from - countIn, rate: this.#rate }];
		this.#scheduledTo = this.#from - countIn;
		this.tick = this.#from - countIn;
		this.#schedule();
		this.#timer = setInterval(() => this.#schedule(), TIMER_MS);
		this.#frame = requestAnimationFrame(this.#onFrame);
		void this.#lockScreen();
	}

	pause(): void {
		if (!this.playing) return;
		this.tick = Math.max(this.#from, this.tickAt(this.#now()));
		this.#stop();
	}

	toggle(): void {
		if (this.playing) this.pause();
		else this.play();
	}

	/** Goes to a position (ticks); playing goes on from there */
	seek(tick: number): void {
		const to = Math.max(0, Math.min(tick, this.end));
		if (!this.playing) {
			this.tick = to;
			return;
		}
		this.#from = to;
		this.#reanchor(to);
	}

	/** Changes the speed; playing goes on from where it is */
	setSpeed(speed: number): void {
		const now = this.#now();
		const at = this.playing ? this.tickAt(now) : 0;
		this.speed = Math.round(Math.max(MIN_SPEED, Math.min(MAX_SPEED, speed)) * 100) / 100;
		if (this.playing) this.#reanchor(at);
	}

	setLoop(loop: Loop | null): void {
		this.loop = loop;
		if (!this.playing || !loop) return;
		const at = this.tickAt(this.#now());
		if (at >= loop.to || at < loop.from - (this.countIn ? measureTicks(this.#song.meter) : 0)) {
			this.#from = loop.from;
			this.#reanchor(loop.from);
		}
	}

	/** Stops everything (leaving the screen) */
	destroy(): void {
		this.#stop();
	}

	#stop(): void {
		this.playing = false;
		if (this.#timer) clearInterval(this.#timer);
		this.#timer = null;
		cancelAnimationFrame(this.#frame);
		piano.silence();
		this.sounding = new Map();
		void this.#wakeLock?.release().catch(() => {});
		this.#wakeLock = null;
	}

	/** Goes on from `tick` now, dropping what was scheduled */
	#reanchor(tick: number): void {
		piano.silence();
		const now = this.#now() + 0.03;
		this.#anchors = [{ time: now, tick, rate: this.#rate }];
		this.#scheduledTo = tick;
		this.#schedule();
	}

	#onFrame = () => {
		if (!this.playing) return;
		const now = this.#now();
		this.tick = this.tickAt(now);
		// (anchors already passed, except the current one, aren't needed any more)
		while (this.#anchors.length > 1 && this.#anchors[1]!.time <= now) this.#anchors.shift();
		this.#updateSounding();
		this.#frame = requestAnimationFrame(this.#onFrame);
	};

	#updateSounding(): void {
		const tick = this.tick;
		const sounding = new Map<number, number>();
		for (const n of this.#song.notes) {
			if (n.start > tick) break;
			if (n.start + n.length > tick) sounding.set(n.key, n.color);
		}
		const old = this.sounding;
		if (sounding.size !== old.size || [...sounding].some(([k, c]) => old.get(k) !== c)) this.sounding = sounding;
	}

	#schedule(): void {
		if (!this.playing) return;
		const horizon = this.#now() + LOOKAHEAD;
		for (;;) {
			const anchor = this.#anchors.at(-1)!;
			const rate = anchor.rate;
			const at = (tick: number) => anchor.time + (tick - anchor.tick) / rate;
			const loop = this.loop;
			const segmentEnd = loop ? loop.to : this.end;
			const target = Math.min(anchor.tick + (horizon - anchor.time) * rate, segmentEnd);
			if (target > this.#scheduledTo) this.#events(this.#scheduledTo, target, at, rate);
			this.#scheduledTo = Math.max(this.#scheduledTo, target);
			if (target < segmentEnd) return;
			const endTime = at(segmentEnd);
			if (!loop) {
				// the end: stop once it's reached
				if (this.#now() >= endTime + 0.3) {
					this.#stop();
					this.tick = this.end;
					this.onend?.();
				}
				return;
			}
			// round the loop: on from its start, right after its end
			if (this.speedUp && this.speed < 1) this.speed = Math.min(1, Math.round((this.speed + 0.05) * 100) / 100);
			this.#anchors.push({ time: endTime, tick: loop.from, rate: this.#rate });
			this.#scheduledTo = loop.from;
			this.#from = loop.from;
		}
	}

	/** Schedules notes and clicks with ticks in [from, to) */
	#events(from: number, to: number, at: (tick: number) => number, rate: number): void {
		if (!this.#context) return;
		const meter = this.#song.meter;
		const beat = beatTicks(meter);
		const measure = measureTicks(meter);
		// clicks: the count-in's (before the start), then the metronome's, on the beats
		const first = Math.ceil(from / beat) * beat;
		for (let t = first; t < to; t += beat) {
			const counting = t < this.#from;
			if (!counting && !this.metronome) continue;
			// (the count-in counts from where playing starts, the metronome from the measures)
			piano.click(at(t), counting ? this.#from - t === measure : t % measure === 0);
		}
		for (const n of this.#song.notes) {
			if (n.start >= to) break;
			if (n.start < from || n.start < this.#from || this.muted.has(n.color)) continue;
			// (a little shorter than written, so repeated notes are heard as two)
			const seconds = Math.max(0.05, n.length / rate - Math.min(0.03, n.length / rate / 4));
			piano.note(n.key, at(n.start), seconds, 0.6);
		}
	}

	async #lockScreen(): Promise<void> {
		try {
			const wakeLock = (navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
			const lock = await wakeLock?.request('screen');
			if (!lock) return;
			if (this.playing) this.#wakeLock = lock;
			else void lock.release();
		} catch {
			// (not offered, or refused: the screen may dim)
		}
	}
}

/** Ticks as "measure.beat" for the screen (measures counted from 1) */
export function positionText(tick: number, meter: TimeSignature): string {
	const measure = measureTicks(meter);
	const m = Math.floor(Math.max(0, tick) / measure);
	const beat = Math.floor((Math.max(0, tick) - m * measure) / beatTicks(meter));
	return `${m + 1}.${beat + 1}`;
}
