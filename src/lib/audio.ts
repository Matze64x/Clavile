/**
 * The piano's sound: a small synthesizer on the Web Audio API (no samples to download, works
 * offline). Each note is one oscillator with a piano-like set of harmonics, a quick attack and a
 * decay that is longer for low notes, through a gentle low-pass filter.
 *
 * Efficiency (Cogito's rule: nothing runs while idle): the audio context is created on the first
 * note (browsers allow sound only after a tap anyway) and suspended a few seconds after the last
 * note ends; a timer runs only while that wait is pending.
 */
import { frequency, type Midi } from '../music/notes';
import type { Sound } from '../course/quiz';
import { settings } from './settings.svelte';

const SUSPEND_AFTER_MS = 4000;

class PianoSound {
	#context: AudioContext | null = null;
	#output: GainNode | null = null;
	#wave: PeriodicWave | null = null;
	#suspendTimer: ReturnType<typeof setTimeout> | null = null;
	/** When the last scheduled note has died away (context time) */
	#busyUntil = 0;
	/** Notes scheduled or sounding (so playback can stop them all) */
	#voices = new Set<{ osc: OscillatorNode; gain: GainNode }>();

	#ensure(): AudioContext | null {
		if (typeof AudioContext === 'undefined') return null;
		if (!this.#context) {
			// iOS: play through the ring/silent switch, like an instrument app (where supported)
			const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
			if (session) session.type = 'playback';
			const context = new AudioContext({ latencyHint: 'interactive' });
			const compressor = context.createDynamicsCompressor();
			compressor.threshold.value = -18;
			compressor.ratio.value = 4;
			const output = context.createGain();
			output.gain.value = 0.5;
			output.connect(compressor).connect(context.destination);
			// harmonics of a soft piano tone: strong fundamental, quickly weaker overtones
			const real = new Float32Array([0, 1, 0.42, 0.24, 0.12, 0.08, 0.05, 0.03, 0.02]);
			this.#wave = context.createPeriodicWave(real, new Float32Array(real.length));
			this.#context = context;
			this.#output = output;
		}
		if (this.#context.state === 'suspended') void this.#context.resume();
		return this.#context;
	}

	/** Plays keys: together (a chord) or one after another, starting now; returns the seconds it lasts */
	play(keys: readonly Midi[], options: { together?: boolean } = {}): number {
		return this.playSound(options.together ? { groups: [keys] } : { groups: keys.map((k) => [k]) });
	}

	/** Plays groups of keys one after another, each group together (a melody, a chord, a progression) */
	playSound(sound: Sound): number {
		const groups = sound.groups.filter((g) => g.length);
		if (!settings.sound || !groups.length) return 0;
		const context = this.#ensure();
		// (no sound before the first tap: browsers keep the context suspended, and notes scheduled on
		// its stopped clock would all sound at once when a later tap starts it)
		if (!context || (context.state !== 'running' && navigator.userActivation && !navigator.userActivation.hasBeenActive)) return 0;
		const chords = groups.some((g) => g.length > 1);
		const gap = chords ? 0.9 : 0.45;
		const length = chords ? 1.3 : 0.9;
		const start = context.currentTime + 0.02;
		groups.forEach((group, i) => {
			const velocity = group.length > 1 ? 0.7 / Math.sqrt(group.length) : 0.75;
			group.forEach((key, j) => this.#note(context, key, start + i * gap + j * 0.012, length, velocity));
		});
		const seconds = (groups.length - 1) * gap + length;
		this.#scheduleSuspend(start + seconds + 1.5);
		return seconds;
	}

	/**
	 * The running audio context for scheduling a song (null without sound: switched off, not
	 * supported, or before the first tap). Context time is what `note` and `click` take.
	 */
	start(): AudioContext | null {
		if (!settings.sound) return null;
		const context = this.#ensure();
		if (!context || (context.state !== 'running' && navigator.userActivation && !navigator.userActivation.hasBeenActive)) return null;
		return context;
	}

	/** Schedules a key at context time `when` for `seconds` (velocity 0–1) */
	note(key: Midi, when: number, seconds: number, velocity = 0.6): void {
		const context = this.#context;
		if (!context) return;
		this.#note(context, key, when, seconds, velocity);
		this.#scheduleSuspend(when + seconds + 1.5);
	}

	/** A metronome click at context time `when` (higher on the measure's first beat) */
	click(when: number, accent: boolean): void {
		const context = this.#context;
		if (!context) return;
		const osc = context.createOscillator();
		osc.type = 'square';
		osc.frequency.value = accent ? 1760 : 1320;
		const gain = context.createGain();
		gain.gain.setValueAtTime(0, when);
		gain.gain.linearRampToValueAtTime(accent ? 0.22 : 0.14, when + 0.002);
		gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
		osc.connect(gain).connect(this.#output!);
		osc.start(when);
		osc.stop(when + 0.06);
		const voice = { osc, gain };
		this.#voices.add(voice);
		osc.onended = () => {
			this.#voices.delete(voice);
			osc.disconnect();
			gain.disconnect();
		};
		this.#scheduleSuspend(when + 0.1);
	}

	/** Stops every scheduled and sounding note at once (a short fade, no click) */
	silence(): void {
		const context = this.#context;
		if (!context) return;
		const now = context.currentTime;
		for (const { osc, gain } of this.#voices) {
			gain.gain.cancelScheduledValues(now);
			gain.gain.setTargetAtTime(0, now, 0.015);
			try {
				osc.stop(now + 0.1);
			} catch {
				// (not started yet: stopping before the start throws in some browsers)
				osc.disconnect();
			}
		}
		this.#voices.clear();
	}

	#note(context: AudioContext, key: Midi, when: number, length: number, velocity: number): void {
		const osc = context.createOscillator();
		osc.setPeriodicWave(this.#wave!);
		osc.frequency.value = frequency(key);
		const filter = context.createBiquadFilter();
		filter.type = 'lowpass';
		filter.frequency.value = Math.min(9000, frequency(key) * 6 + 600);
		const gain = context.createGain();
		// low notes ring longer, as on a piano
		const decay = 0.5 + 1.6 * Math.max(0, (84 - key) / 48);
		gain.gain.setValueAtTime(0, when);
		gain.gain.linearRampToValueAtTime(velocity, when + 0.006);
		gain.gain.setTargetAtTime(velocity * 0.35, when + 0.006, decay / 3);
		// release at the end of the note
		gain.gain.setTargetAtTime(0, when + length, 0.12);
		const stop = when + length + 0.8;
		osc.connect(filter).connect(gain).connect(this.#output!);
		osc.start(when);
		osc.stop(stop);
		const voice = { osc, gain };
		this.#voices.add(voice);
		osc.onended = () => {
			this.#voices.delete(voice);
			osc.disconnect();
			filter.disconnect();
			gain.disconnect();
		};
		this.#busyUntil = Math.max(this.#busyUntil, stop);
	}

	#scheduleSuspend(until: number): void {
		this.#busyUntil = Math.max(this.#busyUntil, until);
		if (this.#suspendTimer) clearTimeout(this.#suspendTimer);
		const context = this.#context!;
		const wait = Math.max(0, (this.#busyUntil - context.currentTime) * 1000) + SUSPEND_AFTER_MS;
		this.#suspendTimer = setTimeout(() => {
			this.#suspendTimer = null;
			// (still sounding: wait again)
			if (context.currentTime < this.#busyUntil) this.#scheduleSuspend(this.#busyUntil);
			else void context.suspend();
		}, wait);
	}
}

export const piano = new PianoSound();
