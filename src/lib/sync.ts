/**
 * Syncing with the user's other devices: Keel's (`keel/sync`) with Clavile's format and names.
 *
 * The names are LITERAL: they're on the user's devices (pairings, last synced) and on the wire (the
 * QR code's prefix, the data channel): never change them.
 */
import { createSync, type Sync, type SyncNames, type SyncReport } from 'keel/sync';
import { notices } from 'keel/ui';
import { syncFormat, type ChangeCounts, type ChangeSummary, type ClavileData } from '../core';
import { keelSettings } from './keel-settings.svelte';
import type { Updates } from 'keel/updates';
import type { Workspace } from './workspace.svelte';

export const SYNC_NAMES: SyncNames = {
	appName: 'Clavile',
	codePrefix: 'CL1',
	channelLabel: 'clavile',
	storageKey: 'clavile-sync-v1',
	lockName: 'clavile-sync',
	lastSyncedKey: 'clavile-last-synced-v1',
};

export type ClavileSync = Sync<ClavileData, ChangeSummary>;

/** What a sync brought in, e.g. "Synced with Desktop. Practice rounds: 1 added, 2 changed." */
export function reportSync(report: SyncReport<ChangeSummary>): void {
	const describe = (c: ChangeCounts, what: string) => {
		const counts = [c.added && `${c.added} added`, c.changed && `${c.changed} changed`, c.deleted && `${c.deleted} removed`].filter(Boolean);
		return counts.length ? [`${what}: ${counts.join(', ')}.`] : [];
	};
	const lines = [...describe(report.changes.rounds, 'Practice rounds'), ...describe(report.changes.songs, 'Songs')];
	if (report.changes.settings) lines.push('Settings changed.');
	if (report.changes.preferences) lines.push('Day and week start changed.');
	if (report.changes.lessons) lines.push(`Lessons completed: ${report.changes.lessons}.`);
	notices.info(`Synced with ${report.peer.name}. ${lines.join(' ')}`);
}

/**
 * The sync for where the app runs (the desktop app's, or a phone's or browser's); a phone's Updates
 * choice changed by Keel goes through `updates` (the service worker's policy)
 */
export function makeSync(workspace: Workspace, updates: Updates): ClavileSync {
	return createSync({ workspace, format: syncFormat, names: SYNC_NAMES, report: reportSync, settings: keelSettings.forSync(updates) });
}
