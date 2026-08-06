/**
 * Client-facing `AlbumProvider` that talks to side-a's own catalog
 * endpoints (`/api/catalog/*`) rather than an external API directly.
 *
 * This is what the UI uses. It keeps all query-shaping, rate-limiting and
 * caching server-side, and — because it implements the same interface —
 * the concrete catalog behind the endpoint can be swapped with no client
 * changes.
 */
import { Effect } from 'effect';
import { CatalogError } from './provider';
import type { AlbumProvider, AlbumRef } from './provider';

export type HttpAlbumProviderOptions = {
	fetch?: typeof fetch;
	/** Base path for the catalog endpoints. */
	basePath?: string;
};

export class HttpAlbumProvider implements AlbumProvider {
	readonly #fetch: typeof fetch;
	readonly #base: string;

	constructor(opts: HttpAlbumProviderOptions = {}) {
		this.#fetch = opts.fetch ?? fetch;
		this.#base = opts.basePath ?? '/api/catalog';
	}

	#get<T>(path: string, failureMessage: string): Effect.Effect<T, CatalogError> {
		return Effect.gen(this, function* () {
			const res = yield* Effect.tryPromise({
				try: () => this.#fetch(`${this.#base}${path}`),
				catch: (cause) => new CatalogError({ message: failureMessage, cause })
			});
			if (!res.ok) {
				return yield* new CatalogError({ message: `${failureMessage}: ${res.status}` });
			}
			return yield* Effect.tryPromise({
				try: () => res.json() as Promise<T>,
				catch: (cause) => new CatalogError({ message: `${failureMessage}: bad response`, cause })
			});
		});
	}

	searchAlbums(query: string): Effect.Effect<AlbumRef[], CatalogError> {
		if (!query.trim()) return Effect.succeed([]);
		return this.#get<AlbumRef[]>(`/search?q=${encodeURIComponent(query)}`, 'Catalog search failed');
	}

	getAlbum(id: string): Effect.Effect<AlbumRef, CatalogError> {
		return this.#get<AlbumRef>(`/album?id=${encodeURIComponent(id)}`, 'Catalog lookup failed');
	}
}
