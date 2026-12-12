/**
 * Syncing with the user's other devices: Keel's (`keel/sync`) with Clavile's format and names (from
 * `src/keel-module.ts`, LITERAL: never change them).
 */
import { createSync, type Sync, type SyncReport } from 'keel/sync';
import { notices } from 'keel/ui';
import { describeChanges, type ChangeSummary, type ClavileData } from '../core';
import keelModule, { SYNC_NAMES } from '../keel-module';
import { keelSettings } from './keel-settings.svelte';
import type { Updates } from 'keel/updates';
import type { Workspace } from './workspace.svelte';

export { SYNC_NAMES };

export type ClavileSync = Sync<ClavileData, ChangeSummary>;

/** What a sync brought in, e.g. "Synced with Desktop. Practice rounds: 1 added, 2 changed." */
export function reportSync(report: SyncReport<ChangeSummary>): void {
	notices.info(`Synced with ${report.peer.name}. ${describeChanges(report.changes)}`);
}

/**
 * The sync for where the app runs (the desktop app's, or a phone's or browser's); a phone's Updates
 * choice changed by Keel goes through `updates` (the service worker's policy)
 */
export function makeSync(workspace: Workspace, updates: Updates): ClavileSync {
	return createSync({ workspace, format: keelModule.sync.format, names: keelModule.sync.names, report: reportSync, settings: keelSettings.forSync(updates) });
}
