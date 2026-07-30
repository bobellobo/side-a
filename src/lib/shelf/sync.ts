/**
 * Pure shelf-merge logic for the anonymous → signed-in upgrade.
 *
 * When a user curates a shelf anonymously (in `LocalStorageShelfStorage`) and
 * then signs in, we must not silently drop what they collected. `mergeShelves`
 * unions the local shelf into the remote one, deduped by the provider-namespaced
 * album id (the same key `shelf.ts` dedupes on), keeping the earliest `addedAt`
 * so "recently added" ordering stays meaningful after the merge.
 *
 * Kept side-effect-free and separate from the runes store so it is trivially
 * unit-testable without a live backend. The pure list invariants elsewhere live
 * in `./shelf` (which this deliberately does not modify).
 */
import type { ShelfItem } from './shelf';

/**
 * Merge two shelves into one deduped list. On an id collision the entry with
 * the smaller `addedAt` (added earlier) wins, so re-signing-in never bumps an
 * album's position. Order follows first-seen: `primary` entries first, then any
 * `secondary`-only entries. Inputs are never mutated.
 */
export function mergeShelves(
	primary: readonly ShelfItem[],
	secondary: readonly ShelfItem[]
): ShelfItem[] {
	const byId = new Map<string, ShelfItem>();
	for (const item of [...primary, ...secondary]) {
		const existing = byId.get(item.ref.id);
		if (!existing) {
			byId.set(item.ref.id, item);
		} else if (item.addedAt < existing.addedAt) {
			byId.set(item.ref.id, { ...existing, addedAt: item.addedAt });
		}
	}
	return [...byId.values()];
}
