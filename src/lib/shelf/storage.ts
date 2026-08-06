/**
 * Persistence seam for the shelf.
 *
 * The shelf is stored locally for now (Phase 2) and durably/cross-device from
 * Phase 4 — so persistence sits behind this small `ShelfStorage` interface and
 * the UI/store only ever talk to the interface. Swapping the localStorage
 * implementation for a remote-backed one (`PocketBaseShelfStorage`,
 * `./pocketbase`) must not touch the store or the UI. Loose coupling is a hard
 * project rule.
 *
 * The methods are **Effect-returning**: local backends never fail, but a
 * remote backend does network I/O and can genuinely fail, and the seam must
 * not leak which one is behind it — every backend fails with the same typed
 * `ShelfStorageError`/`ShelfAuthError`. See `store.svelte.ts` for the async
 * hydration built on top.
 */
import { Data, Effect } from 'effect';
import type { ShelfItem } from './shelf';

/** Every way loading/saving the shelf can fail (network, backend errors). */
export class ShelfStorageError extends Data.TaggedError('ShelfStorageError')<{
	readonly operation: 'load' | 'save';
	readonly message: string;
	readonly cause?: unknown;
}> {}

/** Raised by backends (e.g. PocketBase) that require a signed-in user. */
export class ShelfAuthError extends Data.TaggedError('ShelfAuthError')<{
	readonly message: string;
}> {}

export interface ShelfStorage {
	/** Load the persisted shelf. Resolves to an empty array when nothing/invalid. */
	load(): Effect.Effect<ShelfItem[], ShelfStorageError | ShelfAuthError>;
	/** Persist the full shelf, replacing any previous state. */
	save(items: readonly ShelfItem[]): Effect.Effect<void, ShelfStorageError | ShelfAuthError>;
}

/**
 * Structural validation over an already-parsed value so corrupt/foreign data
 * never crashes the UI. Exported so remote backends (`./pocketbase`) reuse the
 * exact same guard on data that arrives, already-parsed, from the network.
 */
export function sanitizeItems(data: unknown): ShelfItem[] {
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
}

/** Parse + validate a JSON string from string-keyed storage (localStorage). */
function parseItems(raw: string | null): ShelfItem[] {
	if (!raw) return [];
	try {
		return sanitizeItems(JSON.parse(raw));
	} catch {
		return [];
	}
}

/** The default key the shelf is persisted under in localStorage. */
export const SHELF_STORAGE_KEY = 'side-a:shelf';

/**
 * localStorage-backed `ShelfStorage`. Guards against SSR / disabled storage
 * (private mode, quotas) by degrading to an in-memory no-op rather than
 * failing, so browsing/searching still works even if persistence fails.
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

	load(): Effect.Effect<ShelfItem[], ShelfStorageError> {
		return Effect.sync(() => {
			const store = this.#storage();
			if (!store) return [];
			try {
				return parseItems(store.getItem(this.#key));
			} catch {
				return [];
			}
		});
	}

	save(items: readonly ShelfItem[]): Effect.Effect<void, ShelfStorageError> {
		return Effect.sync(() => {
			const store = this.#storage();
			if (!store) return;
			try {
				store.setItem(this.#key, JSON.stringify(items));
			} catch {
				// Ignore quota / disabled-storage errors: persistence is best-effort.
			}
		});
	}
}

/** In-memory `ShelfStorage` — used for SSR and unit tests. */
export class MemoryShelfStorage implements ShelfStorage {
	#items: ShelfItem[];

	constructor(initial: readonly ShelfItem[] = []) {
		this.#items = [...initial];
	}

	load(): Effect.Effect<ShelfItem[], ShelfStorageError> {
		return Effect.sync(() => [...this.#items]);
	}

	save(items: readonly ShelfItem[]): Effect.Effect<void, ShelfStorageError> {
		return Effect.sync(() => {
			this.#items = [...items];
		});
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
