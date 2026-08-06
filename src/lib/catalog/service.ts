/**
 * Effect `Context.Tag`/`Layer` wiring for the catalog seam.
 *
 * `AlbumProvider` (`./provider.ts`) is itself an Effect-native interface —
 * `searchAlbums`/`getAlbum` return `Effect`s that fail with the typed
 * `CatalogError`. This module only lifts a concrete `AlbumProvider`
 * instance into the `AlbumCatalog` service so callers (`$lib/server/catalog.ts`)
 * can compose/run it through a `Layer` instead of holding a bare instance.
 */
import { Context, Layer } from 'effect';
import type { AlbumProvider } from './provider';

export class AlbumCatalog extends Context.Tag('side-a/AlbumCatalog')<
	AlbumCatalog,
	AlbumProvider
>() {}

/** Lift a concrete `AlbumProvider` into an `AlbumCatalog` Layer. */
export function layerFromProvider(provider: AlbumProvider): Layer.Layer<AlbumCatalog> {
	return Layer.succeed(AlbumCatalog, provider);
}
