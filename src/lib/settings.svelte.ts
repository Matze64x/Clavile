/**
 * Per-device settings (not part of the data file; the round preferences are, see `Preferences` in the
 * core). Kept in localStorage, which can be unavailable (private windows, blocked storage): then the
 * defaults apply and changes last until the page is closed. Other tabs pick up changes through the
 * `storage` event.
 */
const KEY = 'clavile-settings-v1';

interface Values {
	/** Installed web app: new versions automatically, or only when the user taps "Update" */
	updates: 'auto' | 'ask';
	/** Desktop app: the file the data is backed up to, or null for none */
	backupPath: string | null;
	/** The piano sounds (off: silent practice, e.g. in public) */
	sound: boolean;
}

const DEFAULTS: Values = { updates: 'auto', backupPath: null, sound: true };

function load(): Values {
	try {
		const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Values>;
		return {
			updates: raw.updates === 'ask' ? 'ask' : 'auto',
			backupPath: typeof raw.backupPath === 'string' && raw.backupPath !== '' ? raw.backupPath : null,
			sound: raw.sound !== false,
		};
	} catch {
		return { ...DEFAULTS };
	}
}

class Settings {
	#values = $state.raw<Values>(load());

	constructor() {
		if (typeof window !== 'undefined') window.addEventListener('storage', (e) => e.key === KEY && (this.#values = load()));
	}

	get updates(): 'auto' | 'ask' {
		return this.#values.updates;
	}
	set updates(updates: 'auto' | 'ask') {
		this.#set({ updates });
	}

	get backupPath(): string | null {
		return this.#values.backupPath;
	}
	set backupPath(backupPath: string | null) {
		this.#set({ backupPath });
	}

	get sound(): boolean {
		return this.#values.sound;
	}
	set sound(sound: boolean) {
		this.#set({ sound });
	}

	#set(changes: Partial<Values>) {
		this.#values = { ...this.#values, ...changes };
		try {
			localStorage.setItem(KEY, JSON.stringify(this.#values));
		} catch {
			// not stored; still applies until the page is closed
		}
	}
}

export const settings = new Settings();
