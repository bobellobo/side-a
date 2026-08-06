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
 * unit-testable with a stub and never imports or depends on a live backend. The
 * SDK itself is Promise-based, so every call into it is lifted with
 * `Effect.tryPromise` at this boundary — the rest of the class is `Effect.gen`.
 */
import { Data, Effect } from 'effect';
import type { ShelfItem } from './shelf';
import { sanitizeItems, ShelfAuthError, ShelfStorageError, type ShelfStorage } from './storage';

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

/** Internal-only signal for a 404 on `getFirstListItem`, caught before it escapes this module. */
class RowNotFoundError extends Data.TaggedError('RowNotFoundError')<{}> {}

export class PocketBaseShelfStorage implements ShelfStorage {
	readonly #pb: ShelfPbClient;
	/** Cache the current user's row id so `save` upserts without re-querying. */
	#rowId: string | null = null;

	constructor(pb: ShelfPbClient) {
		this.#pb = pb;
	}

	/** The signed-in user id, or fail — this backend requires authentication. */
	#userId(): Effect.Effect<string, ShelfAuthError> {
		const id = this.#pb.authStore.record?.id;
		return id
			? Effect.succeed(id)
			: new ShelfAuthError({ message: 'PocketBaseShelfStorage: no authenticated user' });
	}

	/** Look up the signed-in user's row; fails with `RowNotFoundError` on a 404. */
	#lookupRow(
		collection: ShelfCollection,
		userId: string
	): Effect.Effect<ShelfRecord, RowNotFoundError | ShelfStorageError> {
		return Effect.tryPromise({
			try: () => collection.getFirstListItem(`user = ${JSON.stringify(userId)}`),
			catch: (cause) =>
				isNotFound(cause)
					? new RowNotFoundError()
					: new ShelfStorageError({ operation: 'load', message: 'PocketBase lookup failed', cause })
		});
	}

	load(): Effect.Effect<ShelfItem[], ShelfStorageError | ShelfAuthError> {
		return Effect.gen(this, function* () {
			const userId = yield* this.#userId();
			const collection = this.#pb.collection(SHELVES_COLLECTION);
			return yield* this.#lookupRow(collection, userId).pipe(
				Effect.map((row) => {
					this.#rowId = row.id;
					return sanitizeItems(row.items);
				}),
				Effect.catchTag('RowNotFoundError', () => {
					this.#rowId = null;
					return Effect.succeed([] as ShelfItem[]);
				})
			);
		});
	}

	save(items: readonly ShelfItem[]): Effect.Effect<void, ShelfStorageError | ShelfAuthError> {
		return Effect.gen(this, function* () {
			const userId = yield* this.#userId();
			const payload = [...items];
			const collection = this.#pb.collection(SHELVES_COLLECTION);

			// Upsert: look up the row if it isn't already known, else create it.
			if (this.#rowId === null) {
				yield* this.#lookupRow(collection, userId).pipe(
					Effect.map((existing) => {
						this.#rowId = existing.id;
					}),
					Effect.catchTag('RowNotFoundError', () => Effect.void)
				);
			}

			if (this.#rowId === null) {
				const created = yield* Effect.tryPromise({
					try: () => collection.create({ user: userId, items: payload }),
					catch: (cause) =>
						new ShelfStorageError({ operation: 'save', message: 'PocketBase create failed', cause })
				});
				this.#rowId = created.id;
			} else {
				yield* Effect.tryPromise({
					try: () => collection.update(this.#rowId!, { items: payload }),
					catch: (cause) =>
						new ShelfStorageError({ operation: 'save', message: 'PocketBase update failed', cause })
				});
			}
		});
	}
}
