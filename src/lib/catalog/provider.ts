/**
 * Provider-agnostic contract for the album *reference* catalog.
 *
 * side-a curates album references (not tracks). Any concrete catalog
 * (MusicBrainz today, Discogs/iTunes/… later) sits behind this thin
 * interface so the catalog can be swapped without touching the rest of
 * the app — and, critically, without touching the streaming/deep-link
 * layer, which is deliberately kept separate (see `$lib/deeplinks`).
 *
 * The interface is Effect-native (not Promise-based): every concrete
 * provider builds its `searchAlbums`/`getAlbum` pipelines with
 * `Effect.gen`/combinators and fails with the typed `CatalogError`, so
 * callers get a real error channel instead of an `unknown` thrown value.
 */
import { Data, Effect } from 'effect';

/** Every way a catalog lookup can fail — network, bad response, bad id. */
export class CatalogError extends Data.TaggedError('CatalogError')<{
	readonly message: string;
	readonly cause?: unknown;
}> {}

/**
 * A single album reference, provider-agnostic.
 *
 * `id` is namespaced by provider (e.g. `mbid:9162580e-…`,
 * `discogs:master:24047`, `itunes:1474815798`) so a reference survives a
 * future provider swap and can be re-resolved against the right adapter.
 */
export type AlbumRef = {
	/** Provider-namespaced stable id, e.g. `mbid:<uuid>`. */
	id: string;
	title: string;
	artist: string;
	/** Original release year (not a reissue/remaster year). */
	year: number;
	/** Cover art URL. Optional — not every album has artwork. */
	cover?: string;
};

export interface AlbumProvider {
	/** Free-text search returning ranked album references. */
	searchAlbums(query: string): Effect.Effect<AlbumRef[], CatalogError>;
	/** Fetch a single album reference by its provider-namespaced id. */
	getAlbum(id: string): Effect.Effect<AlbumRef, CatalogError>;
}

/** Split a namespaced id into its provider prefix and provider-local id. */
export function parseProviderId(
	id: string
): Effect.Effect<{ provider: string; localId: string }, CatalogError> {
	const idx = id.indexOf(':');
	if (idx === -1) {
		return new CatalogError({ message: `Malformed provider id (missing namespace): ${id}` });
	}
	return Effect.succeed({ provider: id.slice(0, idx), localId: id.slice(idx + 1) });
}
