import { describe, it, expect } from 'vitest';
import { Effect } from 'effect';
import { MemoryPreferencesStorage, PreferencesStorageError } from './storage';
import { PreferencesStorageService, layerFromStorage } from './service';

describe('layerFromStorage (prefs)', () => {
	it('round-trips load/save through the Layer', async () => {
		const layer = layerFromStorage(new MemoryPreferencesStorage());
		const prefs = { preferredPlatform: 'spotify' };

		await Effect.runPromise(
			Effect.provide(Effect.andThen(PreferencesStorageService, (s) => s.save(prefs)), layer)
		);
		const loaded = await Effect.runPromise(
			Effect.provide(Effect.andThen(PreferencesStorageService, (s) => s.load()), layer)
		);

		expect(loaded).toEqual(prefs);
	});

	it('rejects with the same error message the storage failed with', async () => {
		const boom = new PreferencesStorageError({ operation: 'load', message: 'prefs storage down' });
		const layer = layerFromStorage({
			load: () => Effect.fail(boom),
			save: () => Effect.fail(boom)
		});

		await expect(
			Effect.runPromise(
				Effect.provide(Effect.andThen(PreferencesStorageService, (s) => s.load()), layer)
			)
		).rejects.toThrow('prefs storage down');
	});
});
