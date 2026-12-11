/**
 * The settings that are Keel's rather than Clavile's (keel/settings' `KeelSettings`): the Updates
 * choice and the desktop backup file. Keel's desktop app shows and changes them for every app (on
 * desktop in `keel-settings.json`, changed while Clavile is closed; a phone's Updates choice over
 * sync). Clavile's own settings keep `updates` and `backupPath` in step: they're read at the start
 * and are the upgrade path. `load()` runs before the app starts (main.ts).
 */
import { KeelSettings } from 'keel/settings';
import { settings } from './settings.svelte';

export const keelSettings = new KeelSettings({
	own: {
		get: () => ({ updates: settings.updates, backupPath: settings.backupPath }),
		set: (v) => {
			settings.updates = v.updates;
			settings.backupPath = v.backupPath;
		},
	},
});
