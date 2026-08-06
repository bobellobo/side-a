/**
 * Reactive shelf store — the thin Svelte-runes layer over the pure shelf
 * logic (`./shelf`), the merge helper (`./sync`), and the persistence seam
 * (`./storage`).
 *
 * All list mutation goes through the pure helpers, so the invariants
 * (dedupe, immutability) are the same ones covered by unit tests. Every
 * mutation is written back through `ShelfStorage`, keeping the backend in sync
 * without the UI knowing which one is behind it.
 *
 * The seam is async (Phase 4), so hydration no longer happens in the
 * constructor: call `hydrate()` after construction and read `loading`/`ready`
 * to drive a first-load spinner. `useStorage()` swaps the backend at runtime —
 * that is how an anonymous local shelf upgrades to the signed-in
 * `PocketBaseShelfStorage`, carrying the local items across so nothing is lost.
 *
 * The public API still takes/returns plain `ShelfStorage`/`Promise`s — Effect
 * only appears internally, where each `load()`/`save()` runs as an
 * `Effect.Effect` through a `ShelfStorageService` `Layer` (`./service.ts`)
 * built from the injected storage. That Layer is what swaps on `useStorage()`.
 */
import { Effect, type Layer } from 'effect';
import type { AlbumRef } from '../catalog/provider';
import {
	addToShelf,
	isOnShelf,
	randomPick,
	removeFromShelf,
	sortShelf,
	type ShelfItem,
	type SortOrder
} from './shelf';
import { mergeShelves } from './sync';
import {
	createShelfStorage,
	type ShelfAuthError,
	type ShelfStorage,
	type ShelfStorageError
} from './storage';
import { ShelfStorageService, layerFromStorage } from './service';

/** True if two shelves hold the same items, comparing only id + addedAt. */
function shelvesEqual(a: readonly ShelfItem[], b: readonly ShelfItem[]): boolean {
	if (a.length !== b.length) return false;
	const byId = new Map(b.map((item) => [item.ref.id, item.addedAt]));
	return a.every((item) => byId.get(item.ref.id) === item.addedAt);
}

export class ShelfStore {
	#layer: Layer.Layer<ShelfStorageService>;
	/** Monotonic token identifying the current backend "generation", guarding stale async results. */
	#storageSeq = 0;
	#items = $state<ShelfItem[]>([]);
	sortOrder = $state<SortOrder>('recent');
	/** Id of the album most recently chosen by "roll the dice", if any. */
	pickedId = $state<string | null>(null);
	/** True while the backend is being loaded (drives a first-load spinner). */
	loading = $state(true);
	/** True once the shelf has hydrated at least once. */
	ready = $state(false);
	/** Set when the most recent remote save failed; cleared on the next successful save/hydrate. Retry is deferred to a follow-up. */
	syncError = $state<string | null>(null);

	constructor(storage: ShelfStorage = createShelfStorage()) {
		this.#layer = layerFromStorage(storage);
	}

	/** Run a `ShelfStorageService` effect against the current backend Layer. */
	#run<A>(
		effect: Effect.Effect<A, ShelfStorageError | ShelfAuthError, ShelfStorageService>
	): Promise<A> {
		return Effect.runPromise(Effect.provide(effect, this.#layer));
	}

	/** Raw shelf items in insertion order. */
	get items(): ShelfItem[] {
		return this.#items;
	}

	/** Shelf items ordered by the current `sortOrder`. */
	get sorted(): ShelfItem[] {
		return sortShelf(this.#items, this.sortOrder);
	}

	get size(): number {
		return this.#items.length;
	}

	has(id: string): boolean {
		return isOnShelf(this.#items, id);
	}

	/** Load the current backend into memory. Safe to call more than once. */
	async hydrate(): Promise<void> {
		const seq = ++this.#storageSeq;
		this.loading = true;
		try {
			const items = await this.#run(Effect.andThen(ShelfStorageService, (s) => s.load()));
			if (seq !== this.#storageSeq) return; // superseded by a newer hydrate()/useStorage()
			this.#items = items;
			this.syncError = null;
		} finally {
			if (seq === this.#storageSeq) {
				this.loading = false;
				this.ready = true;
			}
		}
	}

	/**
	 * Swap the backing storage and re-hydrate from it. With `carryOver` (used on
	 * sign-in), the current in-memory shelf is merged into the new backend and
	 * persisted, so an anonymous local shelf survives the upgrade to remote sync.
	 *
	 * Guarded by a monotonic `#storageSeq` token: if another `useStorage()`/`hydrate()`
	 * call starts before this one's `load()` resolves, this call's result is dropped
	 * instead of clobbering the newer backend/items (e.g. sign-in immediately followed
	 * by sign-out before the remote load lands).
	 */
	async useStorage(storage: ShelfStorage, opts: { carryOver?: boolean } = {}): Promise<void> {
		const seq = ++this.#storageSeq;
		const carried = this.#items;
		this.loading = true;
		this.#layer = layerFromStorage(storage);
		try {
			const loaded = await this.#run(Effect.andThen(ShelfStorageService, (s) => s.load()));
			if (seq !== this.#storageSeq) return; // superseded by a newer useStorage()/hydrate()
			if (opts.carryOver && carried.length > 0) {
				const merged = mergeShelves(carried, loaded);
				this.#items = merged;
				if (!shelvesEqual(merged, loaded)) {
					try {
						await this.#run(Effect.andThen(ShelfStorageService, (s) => s.save(merged)));
						if (seq === this.#storageSeq) this.syncError = null;
					} catch {
						if (seq === this.#storageSeq) {
							this.syncError = 'Could not sync your shelf. Changes may not be saved remotely.';
						}
					}
				} else {
					this.syncError = null;
				}
			} else {
				this.#items = loaded;
				this.syncError = null;
			}
		} finally {
			if (seq === this.#storageSeq) {
				this.loading = false;
				this.ready = true;
			}
		}
	}

	/** Persist the given list and reflect it in memory. */
	#commit(next: ShelfItem[]): void {
		this.#items = next;
		const seq = this.#storageSeq;
		// Persistence is best-effort and async; the in-memory update is what the
		// UI reacts to, so we don't block interactions on the network round-trip.
		// A rejected save surfaces as `syncError` for the UI; retry is deferred to a follow-up.
		this.#run(Effect.andThen(ShelfStorageService, (s) => s.save(next)))
			.then(() => {
				if (seq === this.#storageSeq) this.syncError = null;
			})
			.catch(() => {
				if (seq === this.#storageSeq) {
					this.syncError = 'Could not sync your shelf. Changes are saved locally only.';
				}
			});
	}

	/** Add an album to the shelf (deduped by id) and persist. */
	add(ref: AlbumRef): void {
		this.#commit(addToShelf(this.#items, ref));
	}

	/** Remove an album from the shelf and persist. */
	remove(id: string): void {
		if (this.pickedId === id) this.pickedId = null;
		this.#commit(removeFromShelf(this.#items, id));
	}

	/** Roll the dice: highlight a random album and return it. */
	rollDice(rng: () => number = Math.random): ShelfItem | undefined {
		const pick = randomPick(this.#items, rng);
		this.pickedId = pick?.ref.id ?? null;
		return pick;
	}
}
