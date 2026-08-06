import { describe, it, expect, beforeEach } from 'vitest';
import { Effect } from 'effect';
import type { AlbumRef } from '../catalog/provider';
import {
	LocalStorageShelfStorage,
	MemoryShelfStorage,
	SHELF_STORAGE_KEY,
	sanitizeItems,
	type ShelfStorage
} from './storage';
import type { ShelfItem } from './shelf';

const run = Effect.runPromise;

const item = (id: string): ShelfItem => ({
	ref: { id, artist: 'A', title: 'B', year: 2000 } as AlbumRef,
	addedAt: 1
});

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

describe('MemoryShelfStorage', () => {
	it('round-trips items and isolates saved snapshots', async () => {
		const storage: ShelfStorage = new MemoryShelfStorage();
		expect(await run(storage.load())).toEqual([]);
		const items = [item('mbid:1')];
		await run(storage.save(items));
		const loaded = await run(storage.load());
		expect(loaded).toEqual(items);
		// mutating the returned array must not affect stored state
		loaded.push(item('mbid:2'));
		expect(await run(storage.load())).toHaveLength(1);
	});
});

describe('LocalStorageShelfStorage', () => {
	beforeEach(() => {
		(globalThis as { localStorage?: unknown }).localStorage = new FakeLocalStorage();
	});

	it('persists items across instances (simulating a reload)', async () => {
		const a = new LocalStorageShelfStorage();
		await run(a.save([item('mbid:1'), item('mbid:2')]));
		const b = new LocalStorageShelfStorage();
		expect((await run(b.load())).map((i) => i.ref.id)).toEqual(['mbid:1', 'mbid:2']);
	});

	it('returns [] for empty, malformed, or non-array data', async () => {
		const storage = new LocalStorageShelfStorage();
		expect(await run(storage.load())).toEqual([]);
		localStorage.setItem(SHELF_STORAGE_KEY, 'not json');
		expect(await run(storage.load())).toEqual([]);
		localStorage.setItem(SHELF_STORAGE_KEY, '{"not":"array"}');
		expect(await run(storage.load())).toEqual([]);
	});

	it('drops structurally invalid entries', async () => {
		const storage = new LocalStorageShelfStorage();
		localStorage.setItem(
			SHELF_STORAGE_KEY,
			JSON.stringify([item('mbid:1'), { bogus: true }, { ref: {}, addedAt: 'x' }])
		);
		expect((await run(storage.load())).map((i) => i.ref.id)).toEqual(['mbid:1']);
	});

	it('degrades to empty when localStorage is unavailable', async () => {
		delete (globalThis as { localStorage?: unknown }).localStorage;
		const storage = new LocalStorageShelfStorage();
		expect(await run(storage.load())).toEqual([]);
		await expect(run(storage.save([item('mbid:1')]))).resolves.not.toThrow();
	});
});

describe('sanitizeItems (shared network/remote guard)', () => {
	it('keeps only structurally valid entries from an already-parsed value', () => {
		const raw = [item('mbid:1'), { bogus: true }, { ref: { id: 'x' }, addedAt: 2 }, null];
		expect(sanitizeItems(raw).map((i) => i.ref.id)).toEqual(['mbid:1']);
	});

	it('returns [] for non-array input', () => {
		expect(sanitizeItems(undefined)).toEqual([]);
		expect(sanitizeItems('nope')).toEqual([]);
		expect(sanitizeItems({ items: [] })).toEqual([]);
	});
});
