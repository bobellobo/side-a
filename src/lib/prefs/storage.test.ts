import { describe, it, expect, beforeEach } from 'vitest';
import { Effect } from 'effect';
import {
	LocalStoragePreferencesStorage,
	MemoryPreferencesStorage,
	PREFS_STORAGE_KEY,
	createPreferencesStorage,
	type PreferencesStorage
} from './storage';
import { DEFAULT_PREFERENCES } from './prefs';

const run = Effect.runPromise;

/** Minimal in-memory localStorage stand-in (no jsdom needed). */
class FakeLocalStorage {
	#map = new Map<string, string>();
	getItem(key: string): string | null {
		return this.#map.has(key) ? this.#map.get(key)! : null;
	}
	setItem(key: string, value: string): void {
		this.#map.set(key, value);
	}
	removeItem(key: string): void {
		this.#map.delete(key);
	}
}

describe('MemoryPreferencesStorage', () => {
	it('round-trips preferences and isolates saved snapshots', async () => {
		const storage: PreferencesStorage = new MemoryPreferencesStorage();
		expect(await run(storage.load())).toEqual(DEFAULT_PREFERENCES);
		await run(storage.save({ preferredPlatform: 'spotify' }));
		const loaded = await run(storage.load());
		expect(loaded).toEqual({ preferredPlatform: 'spotify' });
		// mutating the returned object must not affect stored state
		loaded.preferredPlatform = 'youtube';
		expect(await run(storage.load())).toEqual({ preferredPlatform: 'spotify' });
	});
});

describe('LocalStoragePreferencesStorage', () => {
	beforeEach(() => {
		(globalThis as { localStorage?: unknown }).localStorage = new FakeLocalStorage();
	});

	it('persists preferences across instances (simulating a reload)', async () => {
		const a = new LocalStoragePreferencesStorage();
		await run(a.save({ preferredPlatform: 'appleMusic' }));
		const b = new LocalStoragePreferencesStorage();
		expect(await run(b.load())).toEqual({ preferredPlatform: 'appleMusic' });
	});

	it('returns defaults for empty, malformed, or invalid data', async () => {
		const storage = new LocalStoragePreferencesStorage();
		expect(await run(storage.load())).toEqual(DEFAULT_PREFERENCES);
		localStorage.setItem(PREFS_STORAGE_KEY, 'not json');
		expect(await run(storage.load())).toEqual(DEFAULT_PREFERENCES);
		localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify({ preferredPlatform: 99 }));
		expect(await run(storage.load())).toEqual(DEFAULT_PREFERENCES);
	});

	it('degrades to defaults / no-op when localStorage is unavailable', async () => {
		delete (globalThis as { localStorage?: unknown }).localStorage;
		const storage = new LocalStoragePreferencesStorage();
		expect(await run(storage.load())).toEqual(DEFAULT_PREFERENCES);
		await expect(run(storage.save({ preferredPlatform: 'spotify' }))).resolves.not.toThrow();
	});
});

describe('createPreferencesStorage', () => {
	it('returns an in-memory backend under SSR (no window)', async () => {
		const storage = createPreferencesStorage();
		expect(storage).toBeInstanceOf(MemoryPreferencesStorage);
		expect(await run(storage.load())).toEqual(DEFAULT_PREFERENCES);
	});
});
