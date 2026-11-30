/**
 * The app's data: the working copy plus its sync state, persisted in the browser storage (also in
 * the desktop app). The logic is Keel's (`keel/workspace`); this gives it Clavile's data format,
 * storage keys and names. Each round is stored under its own key, everything else under one, so an
 * answer writes only its round.
 *
 * The keys are literal and must never change: they're on the users' devices (a typo reads as lost
 * data; `tests/e2e/import-export.spec.ts` seeds them).
 */
import { Workspace as KeelWorkspace, type ImportCandidate as KeelImportCandidate } from 'keel/workspace';
import {
	EMPTY_DATA,
	FORMAT_VERSION,
	nowUtcSeconds,
	parseClavile,
	planImport,
	roundToJson,
	serializeClavile,
	serializeWithoutRounds,
	withRounds,
	type ClavileData,
	type ImportPlan,
	type UtcSeconds,
} from '../core';
import { hashText } from 'keel/sync';
import { files } from './desktop';
import { settings } from './settings.svelte';

export class Workspace extends KeelWorkspace<ClavileData, ImportPlan, UtcSeconds> {
	constructor() {
		super({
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
			now: nowUtcSeconds,
			defaultFileName: 'clavile.json',
			files,
			backupPath: { get: () => settings.backupPath, set: (path) => (settings.backupPath = path) },
		});
	}
}

export type ImportCandidate = KeelImportCandidate<ClavileData, ImportPlan>;
