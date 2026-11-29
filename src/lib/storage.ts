/**
 * Persists the workspace in the browser (IndexedDB), as file-format text in parts: each round under
 * its own key, everything else under one, so a move writes only its round (with years of rounds,
 * rewriting everything on every tap took tens of milliseconds and battery).
 */
import { createStore, del, get, promisifyRequest } from 'idb-keyval';

// idb-keyval's default database and store, opened explicitly to write several keys in one transaction
const store = createStore('keyval-store', 'keyval');

/** A snapshot as file text (assembled from its parts when loaded) */
export interface StoredSnapshot {
	readonly working: string;
	readonly fileName: string | null;
}

export interface StoredWorkspace {
	readonly current: StoredSnapshot;
	/** The state before the last import, to undo it */
	readonly beforeImport: StoredSnapshot | null;
	/** Counts the saves, so a tab can tell that another one saved since it loaded (missing: 0) */
	readonly revision?: number;
}

/** Another tab saved the workspace since this one loaded it: reload and try again. */
export class StaleWorkspaceError extends Error {
	constructor() {
		super('Another tab changed the data at the same time. Please try again.');
	}
}

/** Everything but the rounds, the file name and the revision (`Head`) */
const KEY = 'clavile-workspace-v1';
/** Each round's line in the file, by id */
const ROUND_PREFIX = 'clavile-round-v1:';
const roundKey = (id: string) => `${ROUND_PREFIX}${id}`;
/** The snapshot before the last import (whole file text; written only by an import or its undo) */
const BEFORE_IMPORT_KEY = 'clavile-before-import-v1';

interface Head {
	/** The file text without rounds (`serializeWithoutRounds`) */
	readonly withoutRounds: string;
	readonly fileName: string | null;
	readonly revision: number;
}

/** What a save writes: the parts that changed since the last save */
export interface WorkspaceChanges {
	readonly withoutRounds: string;
	readonly fileName: string | null;
	/** Rounds to write (id → line) */
	readonly rounds: ReadonlyMap<string, string>;
	/** Rounds to delete */
	readonly deleted: readonly string[];
	/** Delete every stored round first (what's stored isn't known, e.g. it couldn't be read) */
	readonly replaceAll?: boolean;
	/** The snapshot before the last import: new text, null to delete it, undefined to keep it */
	readonly beforeImport?: StoredSnapshot | null;
}

const roundRange = () => IDBKeyRange.bound(ROUND_PREFIX, `${ROUND_PREFIX}\uffff`);

// One channel for sending and receiving: a channel doesn't receive its own messages, so a tab is
// only told about saves of other tabs (a second channel object in the same tab would hear them).
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('clavile-workspace');

/** The data last agreed on with another device (see `core/peer-sync.ts`), as file-format text */
export interface StoredBaseText {
	readonly text: string;
	readonly hash: string;
	/** The merger's base before this one, until the other device confirms this one */
	readonly previous?: { readonly text: string; readonly hash: string } | null;
}

const BASE_PREFIX = 'clavile-base-v1:';
const baseKey = (peer: string) => `${BASE_PREFIX}${peer}`;

/** The stored workspace, its parts put together; `withRounds` puts round lines into the text without rounds */
export async function loadWorkspace(withRounds: (withoutRounds: string, lines: readonly string[]) => string): Promise<StoredWorkspace | undefined> {
	const [head, lines, beforeImport] = await store('readonly', (s) =>
		Promise.all([
			promisifyRequest(s.get(KEY)) as Promise<Head | undefined>,
			promisifyRequest(s.getAll(roundRange())) as Promise<string[]>,
			promisifyRequest(s.get(BEFORE_IMPORT_KEY)) as Promise<StoredSnapshot | undefined>,
		]),
	);
	if (!head) return undefined;
	return { current: { working: withRounds(head.withoutRounds, lines), fileName: head.fileName }, beforeImport: beforeImport ?? null, revision: head.revision };
}

export async function loadBase(peer: string): Promise<StoredBaseText | undefined> {
	return get<StoredBaseText>(baseKey(peer), store);
}

/**
 * Saves the workspace's changed parts and, if given, another device's base (null: delete it;
 * 'forget all': delete every device's base) in one transaction: either all is saved or nothing.
 * `revision` is the one this tab loaded or saved last: if another tab saved since, nothing is saved
 * and it throws `StaleWorkspaceError` (else one tab's save would silently overwrite the other's).
 * Returns the new revision. Tells other open tabs, so they reload.
 */
export async function saveWorkspace(
	changes: WorkspaceChanges,
	revision: number,
	base?: { peer: string; value: StoredBaseText | null } | 'forget all',
): Promise<number> {
	/** Why the transaction was aborted here (else the browser reports only "aborted") */
	let failure: unknown = null;
	await store('readwrite', (s) => {
		const request = s.get(KEY);
		request.onsuccess = () => {
			try {
				if (((request.result as Head | undefined)?.revision ?? 0) !== revision) throw new StaleWorkspaceError();
				s.put({ withoutRounds: changes.withoutRounds, fileName: changes.fileName, revision: revision + 1 } satisfies Head, KEY);
				// (requests in a transaction run in order: the deletions come before the writes)
				if (changes.replaceAll) s.delete(roundRange());
				for (const id of changes.deleted) s.delete(roundKey(id));
				for (const [id, text] of changes.rounds) s.put(text, roundKey(id));
				if (changes.beforeImport === null) s.delete(BEFORE_IMPORT_KEY);
				else if (changes.beforeImport) s.put(changes.beforeImport, BEFORE_IMPORT_KEY);
				if (base === 'forget all') {
					s.delete(IDBKeyRange.bound(BASE_PREFIX, `${BASE_PREFIX}\uffff`));
				} else if (base) {
					if (base.value) s.put(base.value, baseKey(base.peer));
					else s.delete(baseKey(base.peer));
				}
			} catch (e) {
				failure = e;
				s.transaction.abort();
			}
		};
		return promisifyRequest(s.transaction).catch((e: unknown) => {
			throw failure ?? e;
		});
	});
	channel?.postMessage('saved');
	return revision + 1;
}

/** Forgets another device's base (when it's unpaired). */
export async function deleteBase(peer: string): Promise<void> {
	await del(baseKey(peer), store);
}

/** Calls `onChange` when another tab saved the workspace. Returns a function to stop listening. */
export function watchWorkspace(onChange: () => void): () => void {
	channel?.addEventListener('message', onChange);
	return () => channel?.removeEventListener('message', onChange);
}

/** Asks the browser not to evict the data under storage pressure (iOS evicts unused site data). */
export async function requestPersistentStorage(): Promise<void> {
	await navigator.storage?.persist?.().catch(() => undefined);
}
