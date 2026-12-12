/**
 * Clavile's merge logic for Keel's desktop app (`keel/module`): the data format, the stored keys,
 * the file names and the sync names, as one self-contained module. The build emits it as
 * `keel-module.js` (vite.config.ts) and the desktop app writes it into its data folder, so Keel can
 * sync Clavile's data in its place while it's closed. The app's Workspace and sync take their
 * options from here too, so the two can't drift.
 *
 * Plain TypeScript: the core and `hashText` only (no Svelte, DOM or Tauri: the build refuses them).
 * Every name and key is LITERAL: they're on the users' devices and on the wire (a typo reads as
 * lost data or a broken pairing; e2e "data stored under the literal keys" and "the phone's pairings
 * … literal keys" check them). Never change them.
 */
import { defineKeelModule } from 'keel/module';
import { hashText, type SyncNames } from 'keel/sync/core';
import {
	describeChanges,
	EMPTY_DATA,
	FORMAT_VERSION,
	parseClavile,
	planImport,
	roundToJson,
	serializeClavile,
	serializeWithoutRounds,
	syncFormat,
	withRounds,
} from './core';

export const SYNC_NAMES: SyncNames = {
	appName: 'Clavile',
	codePrefix: 'CL1',
	channelLabel: 'clavile',
	storageKey: 'clavile-sync-v1',
	lockName: 'clavile-sync',
	lastSyncedKey: 'clavile-last-synced-v1',
};

export default defineKeelModule({
	keelModule: 1,
	workspace: {
		format: {
			empty: EMPTY_DATA,
			parse: parseClavile,
			serialize: serializeClavile,
			planImport, // core/sync.ts
			// the stored data was written by a newer version: an update helps, clearing would lose it
			isNewer: (errors) => errors[0]?.path === 'version' && errors[0].message.includes('newer version'),
			// nothing worth backing up (e.g. just cleared: the backup keeps the last data instead)
			isEmpty: (d) => d.rounds.length + d.settings.length + d.lessons.length === 0 && d.preferences.edited === null,
		},
		// each round under its own key, everything else under one: an answer writes only its round
		storage: {
			layout: 'records',
			headKey: 'clavile-workspace-v1',
			headTextField: 'withoutRounds',
			recordPrefix: 'clavile-round-v1:',
			beforeImportKey: 'clavile-before-import-v1',
			records: (d) => d.rounds,
			recordText: roundToJson,
			textWithoutRecords: serializeWithoutRounds,
			textWithRecords: withRounds,
			// (data of an older format is written anew in full: its round lines alone would read differently now)
			isCurrentFormat: (text) => text.startsWith(`{\n\t"version": ${FORMAT_VERSION},`),
		},
		basePrefix: 'clavile-base-v1:',
		channel: 'clavile-workspace',
		hash: hashText,
		defaultFileName: 'clavile.json',
	},
	files: { fileTypeName: 'Clavile file', backupFileName: 'clavile-backup.json' },
	sync: { format: syncFormat, names: SYNC_NAMES },
	describe: (changes) => describeChanges(changes) || 'Nothing changed.',
});
