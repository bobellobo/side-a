/**
 * Persistence seam for the shelf.
 *
 * The shelf is stored locally for now (Phase 2). Phase 4 adds durable,
 * cross-device sync — so persistence sits behind this small `ShelfStorage`
 * interface and the UI/store only ever talk to the interface. Swapping the
 * localStorage implementation for a remote-backed one later must not touch
 * the store or the UI. Loose coupling is a hard project rule.
 */
import type { ShelfItem } from './shelf';

export interface ShelfStorage {
	/** Load the persisted shelf. Returns an empty array when nothing/invalid. */
	load(): ShelfItem[];
	/** Persist the full shelf, replacing any previous state. */
	save(items: readonly ShelfItem[]): void;
}

/** Basic structural validation so corrupt/foreign data never crashes the UI. */
function parseItems(raw: string | null): ShelfItem[] {
	if (!raw) return [];
	try {
		const data = JSON.parse(raw);
		if (!Array.isArray(data)) return [];
		return data.filter(
			(item): item is ShelfItem =>
				!!item &&
				typeof item === 'object' &&
				typeof item.addedAt === 'number' &&
				!!item.ref &&
				typeof item.ref.id === 'string' &&
				typeof item.ref.title === 'string' &&
				typeof item.ref.artist === 'string' &&
				typeof item.ref.year === 'number'
		);
	} catch {
		return [];
	}
}

/** The default key the shelf is persisted under in localStorage. */
export const SHELF_STORAGE_KEY = 'side-a:shelf';

/**
 * localStorage-backed `ShelfStorage`. Guards against SSR / disabled storage
 * (private mode, quotas) by degrading to an in-memory no-op rather than
 * throwing, so browsing/searching still works even if persistence fails.
 */
export class LocalStorageShelfStorage implements ShelfStorage {
	readonly #key: string;

	constructor(key: string = SHELF_STORAGE_KEY) {
		this.#key = key;
	}

	#storage(): Storage | null {
		try {
			if (typeof localStorage === 'undefined') return null;
			return localStorage;
		} catch {
			return null;
		}
	}

	load(): ShelfItem[] {
		const store = this.#storage();
		if (!store) return [];
		try {
			return parseItems(store.getItem(this.#key));
		} catch {
			return [];
		}
	}

	save(items: readonly ShelfItem[]): void {
		const store = this.#storage();
		if (!store) return;
		try {
			store.setItem(this.#key, JSON.stringify(items));
		} catch {
			// Ignore quota / disabled-storage errors: persistence is best-effort.
		}
	}
}

/** In-memory `ShelfStorage` — used for SSR and unit tests. */
export class MemoryShelfStorage implements ShelfStorage {
	#items: ShelfItem[];

	constructor(initial: readonly ShelfItem[] = []) {
		this.#items = [...initial];
	}

	load(): ShelfItem[] {
		return [...this.#items];
	}

	save(items: readonly ShelfItem[]): void {
		this.#items = [...items];
	}
}

/**
 * Pick the right storage for the current environment: localStorage in the
 * browser, in-memory everywhere else (SSR / tests). Callers can inject a
 * custom `ShelfStorage` to swap the backend without changes here.
 */
export function createShelfStorage(): ShelfStorage {
	if (typeof window !== 'undefined') return new LocalStorageShelfStorage();
	return new MemoryShelfStorage();
}
