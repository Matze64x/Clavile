/**
 * Today's date, kept current: views stay mounted for as long as the app is open, so anything that
 * depends on "today" reads it from here to follow a new day. A day starts at the user's chosen
 * time (`dayStart`, set from the data's preferences by `App`), so after midnight it can still be
 * yesterday.
 */
import { nowUtcSeconds, today, type UtcSeconds } from '../core';

class Clock {
	/** Bumped to recompute `today`; it only changes (and wakes dependents) when the day does */
	#tick = $state(0);
	/** When a new day starts, in minutes after midnight (the data's `preferences.dayStart`) */
	dayStart = $state(0);
	readonly today = $derived.by(() => {
		void this.#tick;
		return today(this.dayStart);
	});
	/** The time, to five minutes (it only wakes dependents when that changes): e.g. what's due for review */
	readonly now = $derived.by(() => {
		void this.#tick;
		return (Math.floor(nowUtcSeconds() / 300) * 300) as UtcSeconds;
	});

	constructor() {
		const tick = () => this.#tick++;
		// (only while the app is seen: it catches up when shown again, below)
		setInterval(() => (typeof document === 'undefined' || document.visibilityState === 'visible') && tick(), 30_000);
		// a phone resumes a paused app without running its timers first: check right away, so a
		// round finished in the morning doesn't count for yesterday
		if (typeof window !== 'undefined') {
			document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && tick());
			window.addEventListener('pageshow', tick);
			window.addEventListener('focus', tick);
		}
	}
}

export const clock = new Clock();
