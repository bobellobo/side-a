import { describe, it, expect, beforeEach } from 'vitest';
import type { AlbumRef } from '../catalog/provider';
import {
	LocalStorageShelfStorage,
	MemoryShelfStorage,
	SHELF_STORAGE_KEY,
	type ShelfStorage
} from './storage';
import type { ShelfItem } from './shelf';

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
	it('round-trips items and isolates saved snapshots', () => {
		const storage: ShelfStorage = new MemoryShelfStorage();
		expect(storage.load()).toEqual([]);
		const items = [item('mbid:1')];
		storage.save(items);
		const loaded = storage.load();
		expect(loaded).toEqual(items);
		// mutating the returned array must not affect stored state
		loaded.push(item('mbid:2'));
		expect(storage.load()).toHaveLength(1);
	});
});

describe('LocalStorageShelfStorage', () => {
	beforeEach(() => {
		(globalThis as { localStorage?: unknown }).localStorage = new FakeLocalStorage();
	});

	it('persists items across instances (simulating a reload)', () => {
		const a = new LocalStorageShelfStorage();
		a.save([item('mbid:1'), item('mbid:2')]);
		const b = new LocalStorageShelfStorage();
		expect(b.load().map((i) => i.ref.id)).toEqual(['mbid:1', 'mbid:2']);
	});

	it('returns [] for empty, malformed, or non-array data', () => {
		const storage = new LocalStorageShelfStorage();
		expect(storage.load()).toEqual([]);
		localStorage.setItem(SHELF_STORAGE_KEY, 'not json');
		expect(storage.load()).toEqual([]);
		localStorage.setItem(SHELF_STORAGE_KEY, '{"not":"array"}');
		expect(storage.load()).toEqual([]);
	});

	it('drops structurally invalid entries', () => {
		const storage = new LocalStorageShelfStorage();
		localStorage.setItem(
			SHELF_STORAGE_KEY,
			JSON.stringify([item('mbid:1'), { bogus: true }, { ref: {}, addedAt: 'x' }])
		);
		expect(storage.load().map((i) => i.ref.id)).toEqual(['mbid:1']);
	});

	it('degrades to empty when localStorage is unavailable', () => {
		delete (globalThis as { localStorage?: unknown }).localStorage;
		const storage = new LocalStorageShelfStorage();
		expect(storage.load()).toEqual([]);
		expect(() => storage.save([item('mbid:1')])).not.toThrow();
	});
});
