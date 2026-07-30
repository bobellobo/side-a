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
 */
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
import { createShelfStorage, type ShelfStorage } from './storage';

export class ShelfStore {
	#storage: ShelfStorage;
	#items = $state<ShelfItem[]>([]);
	sortOrder = $state<SortOrder>('recent');
	/** Id of the album most recently chosen by "roll the dice", if any. */
	pickedId = $state<string | null>(null);
	/** True while the backend is being loaded (drives a first-load spinner). */
	loading = $state(true);
	/** True once the shelf has hydrated at least once. */
	ready = $state(false);

	constructor(storage: ShelfStorage = createShelfStorage()) {
		this.#storage = storage;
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
		this.loading = true;
		try {
			this.#items = await this.#storage.load();
		} finally {
			this.loading = false;
			this.ready = true;
		}
	}

	/**
	 * Swap the backing storage and re-hydrate from it. With `carryOver` (used on
	 * sign-in), the current in-memory shelf is merged into the new backend and
	 * persisted, so an anonymous local shelf survives the upgrade to remote sync.
	 */
	async useStorage(storage: ShelfStorage, opts: { carryOver?: boolean } = {}): Promise<void> {
		const carried = this.#items;
		this.loading = true;
		this.#storage = storage;
		try {
			const loaded = await storage.load();
			if (opts.carryOver && carried.length > 0) {
				const merged = mergeShelves(carried, loaded);
				this.#items = merged;
				if (merged.length !== loaded.length) await storage.save(merged);
			} else {
				this.#items = loaded;
			}
		} finally {
			this.loading = false;
			this.ready = true;
		}
	}

	/** Persist the given list and reflect it in memory. */
	#commit(next: ShelfItem[]): void {
		this.#items = next;
		// Persistence is best-effort and async; the in-memory update is what the
		// UI reacts to, so we don't block interactions on the network round-trip.
		void this.#storage.save(next);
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
