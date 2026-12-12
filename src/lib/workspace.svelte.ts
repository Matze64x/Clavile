/**
 * The app's data: the working copy plus its sync state, persisted in the browser storage (also in
 * the desktop app: files there). The logic is Keel's (`keel/workspace`); Clavile's data format,
 * storage keys and names are in `src/keel-module.ts`, shared with Keel's desktop app.
 */
import { Workspace as KeelWorkspace, type ImportCandidate as KeelImportCandidate } from 'keel/workspace';
import { nowUtcSeconds, type ClavileData, type ImportPlan, type UtcSeconds } from '../core';
import keelModule from '../keel-module';
import { files } from './desktop';
import { keelSettings } from './keel-settings.svelte';

export class Workspace extends KeelWorkspace<ClavileData, ImportPlan, UtcSeconds> {
	constructor() {
		// (format, keys and names from the module Keel's desktop app gets too: src/keel-module.ts)
		super({ ...keelModule.workspace, now: nowUtcSeconds, files, backupPath: keelSettings.backupPathSetting });
	}
}

export type ImportCandidate = KeelImportCandidate<ClavileData, ImportPlan>;
