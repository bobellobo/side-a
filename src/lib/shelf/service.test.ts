import { describe, it, expect } from 'vitest';
import { Effect } from 'effect';
import type { AlbumRef } from '../catalog/provider';
import type { ShelfItem } from './shelf';
import { MemoryShelfStorage, ShelfStorageError } from './storage';
import { ShelfStorageService, layerFromStorage } from './service';

const item = (id: string): ShelfItem => ({
	ref: { id, artist: 'A', title: 'B', year: 2000 } as AlbumRef,
	addedAt: 1
});

describe('layerFromStorage (shelf)', () => {
	it('round-trips load/save through the Layer', async () => {
		const layer = layerFromStorage(new MemoryShelfStorage());
		const items = [item('mbid:1')];

		await Effect.runPromise(
			Effect.provide(Effect.andThen(ShelfStorageService, (s) => s.save(items)), layer)
		);
		const loaded = await Effect.runPromise(
			Effect.provide(Effect.andThen(ShelfStorageService, (s) => s.load()), layer)
		);

		expect(loaded).toEqual(items);
	});

	it('rejects with the same error message the storage failed with', async () => {
		const boom = new ShelfStorageError({ operation: 'load', message: 'storage down' });
		const layer = layerFromStorage({
			load: () => Effect.fail(boom),
			save: () => Effect.fail(boom)
		});

		await expect(
			Effect.runPromise(Effect.provide(Effect.andThen(ShelfStorageService, (s) => s.load()), layer))
		).rejects.toThrow('storage down');
	});
});
