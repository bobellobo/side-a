/**
 * Effect `Context.Tag`/`Layer` wiring for the shelf persistence seam.
 *
 * `ShelfStorage` (`./storage.ts`) is itself Effect-native, so this module
 * only lifts a concrete `ShelfStorage` instance (`LocalStorageShelfStorage`,
 * `MemoryShelfStorage`, `PocketBaseShelfStorage`) into the
 * `ShelfStorageService` so `ShelfStore` (`./store.svelte.ts`) can
 * compose/run it through a `Layer` instead of holding a bare instance
 * directly.
 */
import { Context, Layer } from 'effect';
import {
	LocalStorageShelfStorage,
	MemoryShelfStorage,
	type ShelfStorage
} from './storage';
import { PocketBaseShelfStorage, type ShelfPbClient } from './pocketbase';

export class ShelfStorageService extends Context.Tag('side-a/ShelfStorage')<
	ShelfStorageService,
	ShelfStorage
>() {}

/** Lift a concrete `ShelfStorage` into a `ShelfStorageService` Layer. */
export function layerFromStorage(storage: ShelfStorage): Layer.Layer<ShelfStorageService> {
	return Layer.succeed(ShelfStorageService, storage);
}

export const MemoryShelfStorageLive: Layer.Layer<ShelfStorageService> = layerFromStorage(
	new MemoryShelfStorage()
);

export const LocalStorageShelfStorageLive: Layer.Layer<ShelfStorageService> = layerFromStorage(
	new LocalStorageShelfStorage()
);

/** Wrap a live PocketBase client as a `ShelfStorageService` Layer. */
export function pocketBaseShelfStorageLive(pb: ShelfPbClient): Layer.Layer<ShelfStorageService> {
	return layerFromStorage(new PocketBaseShelfStorage(pb));
}
