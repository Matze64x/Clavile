/** Points in time as the data stores them (whole seconds since the Unix epoch, UTC), and calendar days. */
import type { Brand } from './brand';

/** A point in time as whole seconds since the Unix epoch, UTC */
export type UtcSeconds = Brand<number, 'UtcSeconds'>;

/** Years a timestamp may have */
export const MIN_YEAR = 1900;
export const MAX_YEAR = 2200;

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isValidDate(year: number, month: number, day: number): boolean {
	if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR || month < 1 || month > 12 || day < 1) return false;
	const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
	return day <= (month === 2 && leap ? 29 : DAYS_IN_MONTH[month - 1]!);
}

function pad(value: number, width = 2): string {
	return value.toString().padStart(width, '0');
}

const MIN_TIME = Date.UTC(MIN_YEAR, 0, 1) / 1000;
const MAX_TIME = Date.UTC(MAX_YEAR, 11, 31, 23, 59, 59) / 1000;

const TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z$/;

/** Parses a timestamp as written in the file: "YYYY-MM-DDTHH:MM:SSZ" (UTC, whole seconds). */
export function parseTimestamp(text: string): UtcSeconds | null {
	const m = TIMESTAMP.exec(text);
	if (!m) return null;
	const [year, month, day, hour, minute, second] = m.slice(1).map(Number) as [number, number, number, number, number, number];
	if (!isValidDate(year, month, day) || hour > 23 || minute > 59 || second > 59) return null;
	return (Date.UTC(year, month - 1, day, hour, minute, second) / 1000) as UtcSeconds;
}

/** Throws for a time the data can't hold (see `isUtcSeconds`) */
export function formatTimestamp(time: UtcSeconds): string {
	if (!isUtcSeconds(time)) throw new RangeError(`Invalid timestamp ${time}`);
	const d = new Date(time * 1000);
	return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}Z`;
}

/** Whether a number is a timestamp the file can hold (whole seconds within the supported years) */
export function isUtcSeconds(value: number): value is UtcSeconds {
	return Number.isInteger(value) && value >= MIN_TIME && value <= MAX_TIME;
}

export function nowUtcSeconds(): UtcSeconds {
	return Math.floor(Date.now() / 1000) as UtcSeconds;
}

// ------------------------------------------------------------------------------------- days

/**
 * A calendar date without time or timezone, "YYYY-MM-DD", so that string comparison is
 * chronological. Deliberately not a JS `Date`, which would shift with the local timezone.
 */
export type CivilDate = Brand<string, 'CivilDate'>;

/** The day of the week: 1 = Monday … 7 = Sunday */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export function civilDate(year: number, month: number, day: number): CivilDate {
	return `${pad(year, 4)}-${pad(month)}-${pad(day)}` as CivilDate;
}

export function dateParts(date: CivilDate): { year: number; month: number; day: number } {
	const [year, month, day] = date.split('-').map(Number) as [number, number, number];
	return { year, month, day };
}

/**
 * The day a point in time belongs to, in the local timezone. With `dayStart` (minutes after
 * midnight, a preference) a day lasts until that time the next morning: at 01:30 with a day start
 * of 04:00, it is still yesterday.
 */
export function dayOf(time: UtcSeconds, dayStart = 0): CivilDate {
	const d = new Date(time * 1000);
	d.setMinutes(d.getMinutes() - dayStart);
	return civilDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

/** Today (see `dayOf`) */
export function today(dayStart = 0): CivilDate {
	return dayOf(nowUtcSeconds(), dayStart);
}

/** The date `days` days later (or earlier, if negative) */
export function addDays(date: CivilDate, days: number): CivilDate {
	const { year, month, day } = dateParts(date);
	const d = new Date(Date.UTC(year, month - 1, day + days));
	return civilDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** Days from `a` to `b` (negative if `b` is earlier) */
export function daysBetween(a: CivilDate, b: CivilDate): number {
	const utc = (d: CivilDate) => {
		const { year, month, day } = dateParts(d);
		return Date.UTC(year, month - 1, day);
	};
	return Math.round((utc(b) - utc(a)) / 86_400_000);
}

export function weekday(date: CivilDate): Weekday {
	const { year, month, day } = dateParts(date);
	return (((new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7) + 1) as Weekday;
}

/** The first day of the week containing `date`, for weeks starting on `weekStart` */
export function startOfWeek(date: CivilDate, weekStart: Weekday): CivilDate {
	return addDays(date, -((weekday(date) - weekStart + 7) % 7));
}
