/**
 * Effect `Context.Tag`/`Layer` wiring for the preferences persistence seam.
 *
 * Mirrors `../shelf/service.ts`: `PreferencesStorage` (`./storage.ts`) is
 * itself Effect-native, so this module only lifts a concrete
 * `PreferencesStorage` instance into the `PreferencesStorageService` so
 * `PreferencesStore` (`./store.svelte.ts`) can compose/run it through a
 * `Layer`.
 */
import { Context, Layer } from 'effect';
import {
	LocalStoragePreferencesStorage,
	MemoryPreferencesStorage,
	type PreferencesStorage
} from './storage';

export class PreferencesStorageService extends Context.Tag('side-a/PreferencesStorage')<
	PreferencesStorageService,
	PreferencesStorage
>() {}

/** Lift a concrete `PreferencesStorage` into a `PreferencesStorageService` Layer. */
export function layerFromStorage(
	storage: PreferencesStorage
): Layer.Layer<PreferencesStorageService> {
	return Layer.succeed(PreferencesStorageService, storage);
}

export const MemoryPreferencesStorageLive: Layer.Layer<PreferencesStorageService> =
	layerFromStorage(new MemoryPreferencesStorage());

export const LocalStoragePreferencesStorageLive: Layer.Layer<PreferencesStorageService> =
	layerFromStorage(new LocalStoragePreferencesStorage());
