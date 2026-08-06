/**
 * Persistence seam for user preferences.
 *
 * Preferences follow the exact shape of the shelf's storage seam
 * (`../shelf/storage.ts`): a small swappable Effect-native interface with a
 * localStorage-backed browser impl, an in-memory impl for SSR/tests, and a
 * shared structural guard (`sanitizePreferences`) reused on data from disk.
 *
 * Preferences are **local-only** today (syncing them to the backend is out of
 * scope), so there is no remote implementation — but keeping the same
 * `Effect`-returning seam means one can be added later without touching the
 * store or the UI, just like the shelf.
 */
import { Data, Effect } from 'effect';
import { DEFAULT_PREFERENCES, sanitizePreferences, type Preferences } from './prefs';

/** Every way loading/saving preferences can fail. */
export class PreferencesStorageError extends Data.TaggedError('PreferencesStorageError')<{
	readonly operation: 'load' | 'save';
	readonly message: string;
	readonly cause?: unknown;
}> {}

export interface PreferencesStorage {
	/** Load the persisted preferences. Resolves to defaults when nothing/invalid. */
	load(): Effect.Effect<Preferences, PreferencesStorageError>;
	/** Persist the full preferences object, replacing any previous state. */
	save(prefs: Preferences): Effect.Effect<void, PreferencesStorageError>;
}

/** Parse + validate a JSON string from string-keyed storage (localStorage). */
function parsePreferences(raw: string | null): Preferences {
	if (!raw) return { ...DEFAULT_PREFERENCES };
	try {
		return sanitizePreferences(JSON.parse(raw));
	} catch {
		return { ...DEFAULT_PREFERENCES };
	}
}

/** The default key preferences are persisted under in localStorage. */
export const PREFS_STORAGE_KEY = 'side-a:prefs';

/**
 * localStorage-backed `PreferencesStorage`. Guards against SSR / disabled
 * storage (private mode, quotas) by degrading to defaults / no-op rather than
 * failing, so the app keeps working even if persistence fails.
 */
export class LocalStoragePreferencesStorage implements PreferencesStorage {
	readonly #key: string;

	constructor(key: string = PREFS_STORAGE_KEY) {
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

	load(): Effect.Effect<Preferences, PreferencesStorageError> {
		return Effect.sync(() => {
			const store = this.#storage();
			if (!store) return { ...DEFAULT_PREFERENCES };
			try {
				return parsePreferences(store.getItem(this.#key));
			} catch {
				return { ...DEFAULT_PREFERENCES };
			}
		});
	}

	save(prefs: Preferences): Effect.Effect<void, PreferencesStorageError> {
		return Effect.sync(() => {
			const store = this.#storage();
			if (!store) return;
			try {
				store.setItem(this.#key, JSON.stringify(prefs));
			} catch {
				// Ignore quota / disabled-storage errors: persistence is best-effort.
			}
		});
	}
}

/** In-memory `PreferencesStorage` — used for SSR and unit tests. */
export class MemoryPreferencesStorage implements PreferencesStorage {
	#prefs: Preferences;

	constructor(initial: Preferences = { ...DEFAULT_PREFERENCES }) {
		this.#prefs = { ...initial };
	}

	load(): Effect.Effect<Preferences, PreferencesStorageError> {
		return Effect.sync(() => ({ ...this.#prefs }));
	}

	save(prefs: Preferences): Effect.Effect<void, PreferencesStorageError> {
		return Effect.sync(() => {
			this.#prefs = { ...prefs };
		});
	}
}

/**
 * Pick the right storage for the current environment: localStorage in the
 * browser, in-memory everywhere else (SSR / tests). Callers can inject a
 * custom `PreferencesStorage` to swap the backend without changes here.
 */
export function createPreferencesStorage(): PreferencesStorage {
	if (typeof window !== 'undefined') return new LocalStoragePreferencesStorage();
	return new MemoryPreferencesStorage();
}
