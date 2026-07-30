/**
 * Remote `ShelfStorage` backed by a self-hosted PocketBase instance.
 *
 * This is the Phase 4 durable, cross-device backend. It sits behind the same
 * `ShelfStorage` seam (`./storage`) as the local/memory impls, so the store and
 * UI never learn a network is involved. Data model (see
 * `docs/deployment/pocketbase.md`, which the server must match exactly):
 *
 *   collection `shelves` (owner-scoped): one row per user
 *     - `user`  relation → the `users` auth collection (unique per user)
 *     - `items` json      → the whole `ShelfItem[]` for that user
 *
 * One row holds the entire shelf as a JSON blob — the shelf is tiny (a list of
 * album references) so there is no reason to normalise per-album. `load()` reads
 * that row's `items`; `save()` upserts it. Owner-only rules on the server
 * guarantee a signed-in user only ever sees their own row.
 *
 * The concrete PocketBase SDK is injected as a narrow `ShelfPbClient` interface
 * (adapt a real client with `toShelfPbClient`, `./pbClient`) so this file is
 * unit-testable with a stub and never imports or depends on a live backend.
 */
import type { ShelfItem } from './shelf';
import { sanitizeItems, type ShelfStorage } from './storage';

/** The collection the app stores shelves in. Must match the server schema. */
export const SHELVES_COLLECTION = 'shelves';

/** A shelves row as returned by PocketBase (only the fields we use). */
export interface ShelfRecord {
	id: string;
	/** The persisted shelf; PocketBase returns json already-parsed. */
	items?: unknown;
}

/** The subset of a PocketBase `RecordService` this storage calls. */
export interface ShelfCollection {
	/** Fetch the first record matching `filter`; rejects (404) when none exist. */
	getFirstListItem(filter: string): Promise<ShelfRecord>;
	create(data: { user: string; items: ShelfItem[] }): Promise<ShelfRecord>;
	update(id: string, data: { items: ShelfItem[] }): Promise<ShelfRecord>;
}

/** The narrow slice of a PocketBase client this storage depends on. */
export interface ShelfPbClient {
	/** The current auth state; `record` is the signed-in user (null when out). */
	readonly authStore: { readonly record: { readonly id: string } | null };
	collection(name: string): ShelfCollection;
}

/** True for a PocketBase "no matching record" (404) error. */
function isNotFound(err: unknown): boolean {
	return typeof err === 'object' && err !== null && 'status' in err && err.status === 404;
}

export class PocketBaseShelfStorage implements ShelfStorage {
	readonly #pb: ShelfPbClient;
	/** Cache the current user's row id so `save` upserts without re-querying. */
	#rowId: string | null = null;

	constructor(pb: ShelfPbClient) {
		this.#pb = pb;
	}

	/** The signed-in user id, or throw — this backend requires authentication. */
	#userId(): string {
		const id = this.#pb.authStore.record?.id;
		if (!id) throw new Error('PocketBaseShelfStorage: no authenticated user');
		return id;
	}

	async load(): Promise<ShelfItem[]> {
		const userId = this.#userId();
		try {
			const row = await this.#pb
				.collection(SHELVES_COLLECTION)
				.getFirstListItem(`user = ${JSON.stringify(userId)}`);
			this.#rowId = row.id;
			return sanitizeItems(row.items);
		} catch (err) {
			if (isNotFound(err)) {
				this.#rowId = null;
				return [];
			}
			throw err;
		}
	}

	async save(items: readonly ShelfItem[]): Promise<void> {
		const userId = this.#userId();
		const payload = [...items];
		const collection = this.#pb.collection(SHELVES_COLLECTION);

		// Upsert: update the known/looked-up row, else create the user's row.
		if (this.#rowId === null) {
			try {
				const existing = await collection.getFirstListItem(`user = ${JSON.stringify(userId)}`);
				this.#rowId = existing.id;
			} catch (err) {
				if (!isNotFound(err)) throw err;
			}
		}

		if (this.#rowId === null) {
			const created = await collection.create({ user: userId, items: payload });
			this.#rowId = created.id;
		} else {
			await collection.update(this.#rowId, { items: payload });
		}
	}
}
