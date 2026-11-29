/**
 * A round's level is the points it is worth: roughly the minutes it takes. Each topic offers its
 * own values (`TopicInfo.levels`), one per difficulty its drill knows (its *rank*, 1, 2, …).
 */
export type Level = number;

export const MAX_LEVEL = 60;

export function isLevel(value: unknown): value is Level {
	return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_LEVEL;
}

