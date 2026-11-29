/**
 * Settings a game declares for itself (shown on its own screen, stored per game kind in the data):
 * each is a choice between a few options. The data keeps every value as text and checks it against
 * the declaration, so a new game brings its own settings without changing the data model.
 */
export interface SettingOption {
	readonly value: string;
	readonly label: string;
	/** What choosing it means, in a sentence */
	readonly note: string;
}

export interface SettingDef {
	readonly key: string;
	readonly label: string;
	readonly options: readonly SettingOption[];
	readonly default: string;
}

export type SettingValues = Readonly<Record<string, string>>;

export function defaultValues(defs: readonly SettingDef[]): SettingValues {
	return Object.fromEntries(defs.map((d) => [d.key, d.default]));
}
