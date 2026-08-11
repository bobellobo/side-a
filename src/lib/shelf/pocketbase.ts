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
import { Effect, pipe } from 'effect';
import type { ShelfItem } from './shelf';
import { sanitizeItems, ShelfAuthError, ShelfStorageError, type ShelfStorage } from './storage';
import { andThen, catchTag, map, tryPromise } from 'effect/Effect';
import type { RowNotFoundError } from './pbClient';
import { succeed } from 'effect/TDeferred';
import { flatMap } from 'effect/Sink';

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
	getFirstListItem(filter: string): Effect.Effect<ShelfRecord, ShelfStorageError | RowNotFoundError>;
	create(data: { user: string; items: ShelfItem[] }): Effect.Effect<ShelfRecord, ShelfStorageError>;
	update(id: string, data: { items: ShelfItem[] }): Effect.Effect<ShelfRecord, ShelfStorageError>;
}

/** The narrow slice of a PocketBase client this storage depends on. */
export interface ShelfPbClient {
	/** The current auth state; `record` is the signed-in user (null when out). */
	readonly authStore: { readonly record: { readonly id: string } | null };
	collection(name: string): ShelfCollection;
}


interface ShelfContext {
  userId: string,
  collection: ShelfCollection
}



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

  #getContext = (): Effect.Effect<ShelfContext, ShelfAuthError> => Effect.all({
    collection: Effect.succeed(this.#pb.collection(SHELVES_COLLECTION)),
    userId: this.#userId()
  });


	/** Look up the signed-in user's row; fails with `RowNotFoundError` on a 404. */
	#lookupRow({ collection,	userId } : ShelfContext): Effect.Effect<ShelfRecord, RowNotFoundError | ShelfStorageError> {
		return collection.getFirstListItem(`user = ${JSON.stringify(userId)}`)
	}

	load(): Effect.Effect<ShelfItem[], ShelfStorageError | ShelfAuthError> {
    return pipe(
        this.#getContext(),
        andThen(this.#lookupRow),
  			map((row) => {
  				this.#rowId = row.id;
  				return sanitizeItems(row.items);
  			}),
  			catchTag('RowNotFoundError', () => {
  				this.#rowId = null;
  				return Effect.succeed([] as ShelfItem[]);
  			})
			)
	}

	save(items: readonly ShelfItem[]): Effect.Effect<void, ShelfStorageError | ShelfAuthError> {
    return Effect.gen(this, function* () {

      const { userId, collection } = yield* this.#getContext();
			const payload = [...items];


			// Upsert: look up the row if it isn't already known, else create it.
			if (this.#rowId === null) {
        yield* pipe(
          this.#lookupRow({userId, collection}),
					map((existing) => this.#rowId = existing.id),
					catchTag('RowNotFoundError', () => Effect.void)
				);
      }

      yield* Effect.if({
        onTrue: () => pipe(
          collection.create({ user: userId, items: payload }),
          map(( created ) => this.#rowId = created.id)
        ),
        onFalse: () =>  collection.update(this.#rowId!, { items: payload })
      })(this.#rowId === null);

		});
	}
}
