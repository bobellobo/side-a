/**
 * Reactive shelf store — the thin Svelte-runes layer over the pure shelf
 * logic (`./shelf`) and the persistence seam (`./storage`).
 *
 * All list mutation goes through the pure helpers, so the invariants
 * (dedupe, immutability) are the same ones covered by unit tests. Every
 * mutation is written straight back through `ShelfStorage`, keeping
 * localStorage in sync without the UI knowing which backend is behind it.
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
import { createShelfStorage, type ShelfStorage } from './storage';

export class ShelfStore {
	readonly #storage: ShelfStorage;
	#items = $state<ShelfItem[]>([]);
	sortOrder = $state<SortOrder>('recent');
	/** Id of the album most recently chosen by "roll the dice", if any. */
	pickedId = $state<string | null>(null);

	constructor(storage: ShelfStorage = createShelfStorage()) {
		this.#storage = storage;
		this.#items = storage.load();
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

	#commit(next: ShelfItem[]): void {
		this.#items = next;
		this.#storage.save(next);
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
