/** The module Keel's desktop app gets (src/keel-module.ts): complete, and with Clavile's literal names */
import { describe, expect, it } from 'vitest';
import { checkKeelModule } from 'keel/module';
import keelModule from '../../src/keel-module';
import { EMPTY_DATA, serializeClavile } from '../../src/core';

describe('keel-module', () => {
	it('is a complete Keel module', () => {
		expect(checkKeelModule(keelModule)).toBe(keelModule);
	});

	it('keeps the keys and names that are on users’ devices and on the wire', () => {
		const { storage, basePrefix, channel, defaultFileName } = keelModule.workspace;
		expect(storage).toMatchObject({ layout: 'records', headKey: 'clavile-workspace-v1', headTextField: 'withoutRounds', recordPrefix: 'clavile-round-v1:', beforeImportKey: 'clavile-before-import-v1' });
		expect({ basePrefix, channel, defaultFileName }).toEqual({ basePrefix: 'clavile-base-v1:', channel: 'clavile-workspace', defaultFileName: 'clavile.json' });
		expect(keelModule.files).toEqual({ fileTypeName: 'Clavile file', backupFileName: 'clavile-backup.json' });
		expect(keelModule.sync.names).toEqual({ appName: 'Clavile', codePrefix: 'CL1', channelLabel: 'clavile', storageKey: 'clavile-sync-v1', lockName: 'clavile-sync', lastSyncedKey: 'clavile-last-synced-v1' });
	});

	it('reads what it writes, and describes a sync in words', () => {
		const { format } = keelModule.workspace;
		const text = format.serialize(EMPTY_DATA);
		expect(text).toBe(serializeClavile(EMPTY_DATA));
		const parsed = format.parse(text);
		expect(parsed.ok && format.isEmpty(parsed.data)).toBe(true);
		const none = { added: 0, changed: 0, deleted: 0 };
		expect(keelModule.describe!({ rounds: { added: 1, changed: 2, deleted: 0 }, songs: none, settings: 0, preferences: false, lessons: 0 })).toBe('Practice rounds: 1 added, 2 changed.');
		expect(keelModule.describe!({ rounds: none, songs: none, settings: 0, preferences: false, lessons: 0 })).toBe('Nothing changed.');
	});
});
