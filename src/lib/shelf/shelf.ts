/**
 * Pure shelf logic — the personal library of curated album *references*.
 *
 * Everything here is deliberately side-effect-free and framework-agnostic
 * so it stays trivially unit-testable: add/remove/dedupe, sorting, and the
 * "roll the dice" random pick are all pure functions over plain arrays.
 * Persistence lives behind `ShelfStorage` (`./storage`) and the reactive
 * wrapper lives in `./store.svelte`.
 */
import type { AlbumRef } from '../catalog/provider';

/**
 * One entry on the shelf: the provider-agnostic album reference plus when
 * the user added it (epoch ms), which powers "recently added" sorting.
 */
export type ShelfItem = {
	ref: AlbumRef;
	/** When this album was added to the shelf (epoch milliseconds). */
	addedAt: number;
};

/** Ways the shelf can be ordered for browsing. */
export type SortOrder = 'artist' | 'title' | 'year' | 'recent';

export const SORT_ORDERS: { value: SortOrder; label: string }[] = [
	{ value: 'recent', label: 'Recently added' },
	{ value: 'artist', label: 'Artist' },
	{ value: 'title', label: 'Title' },
	{ value: 'year', label: 'Release year' }
];

/** True when an album with this id is already on the shelf. */
export function isOnShelf(items: readonly ShelfItem[], id: string): boolean {
	return items.some((item) => item.ref.id === id);
}

/**
 * Add an album to the shelf, deduped by provider-namespaced id. A no-op
 * (returns the same list content) when the album is already present, so
 * the shelf never holds two references to the same album.
 */
export function addToShelf(
	items: readonly ShelfItem[],
	ref: AlbumRef,
	addedAt: number = Date.now()
): ShelfItem[] {
	if (isOnShelf(items, ref.id)) return [...items];
	return [...items, { ref, addedAt }];
}

/** Remove the album with the given id from the shelf. */
export function removeFromShelf(items: readonly ShelfItem[], id: string): ShelfItem[] {
	return items.filter((item) => item.ref.id !== id);
}

/**
 * Return a new, sorted copy of the shelf. Pure and stable: it never
 * mutates the input. Text sorts are case-insensitive and locale-aware;
 * "recent" is newest-first, "year" is oldest-first.
 */
export function sortShelf(items: readonly ShelfItem[], order: SortOrder): ShelfItem[] {
	const copy = [...items];
	const byText = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' });
	switch (order) {
		case 'artist':
			return copy.sort(
				(a, b) => byText(a.ref.artist, b.ref.artist) || byText(a.ref.title, b.ref.title)
			);
		case 'title':
			return copy.sort((a, b) => byText(a.ref.title, b.ref.title));
		case 'year':
			return copy.sort((a, b) => a.ref.year - b.ref.year || byText(a.ref.title, b.ref.title));
		case 'recent':
			return copy.sort((a, b) => b.addedAt - a.addedAt);
	}
}

/**
 * "Roll the dice": pick a random album from the shelf. Returns `undefined`
 * for an empty shelf. `rng` (0..1) is injectable so the pick is testable.
 */
export function randomPick(
	items: readonly ShelfItem[],
	rng: () => number = Math.random
): ShelfItem | undefined {
	if (items.length === 0) return undefined;
	const index = Math.min(items.length - 1, Math.floor(rng() * items.length));
	return items[index];
}
