/**
 * Server-side catalog wiring.
 *
 * The outbound MusicBrainz/CAA calls happen *here*, server-side, so we can:
 *   - send the descriptive User-Agent MusicBrainz requires,
 *   - honor the ~1 req/s rate limit, and
 *   - add a TTL cache,
 * without leaking query-shaping into the client. A concrete `AlbumProvider`
 * is wrapped in an `AlbumCatalog` `Layer` (`$lib/catalog/service.ts`) that
 * composes the rate limiter and cache as genuine Effect primitives
 * (`RateLimiter`, `Cache`) rather than hand-rolled promise chains, and is run
 * through a single module-level `ManagedRuntime` reused by the SvelteKit
 * endpoints.
 *
 * This keeps the provider swappable: to change catalogs, swap the provider
 * constructed here — nothing else (including the deep-link layer) changes.
 * `searchAlbums`/`getAlbum` resolve to an Effect `Exit`, so the `+server.ts`
 * endpoints can translate the typed `CatalogError` into an HTTP response
 * without losing it to `Effect.runPromise`'s `FiberFailure` wrapping.
 */
import { Cache, Effect, Exit, Layer, ManagedRuntime, RateLimiter } from 'effect';
import { MusicBrainzProvider } from '$lib/catalog/musicBrainz/musicbrainz';
import type { AlbumRef, CatalogError } from '$lib/catalog/provider';
import { AlbumCatalog } from '$lib/catalog/service';

// Descriptive User-Agent (MusicBrainz requirement). Update contact as needed.
const USER_AGENT = 'side-a/0.1 ( https://github.com/bobellobo/side-a )';

/** Minimum spacing between outbound MusicBrainz requests (~1 req/s). */
const MIN_INTERVAL = '1100 millis';

/** Cache entries for this long. */
const CACHE_TTL = '5 minutes';

// Swap this line to change catalogs — the endpoints depend only on the
// `AlbumProvider` interface, never on the concrete provider.
const provider = new MusicBrainzProvider({ userAgent: USER_AGENT });

/**
 * The `AlbumCatalog` service: the raw `MusicBrainzProvider` behind a
 * `RateLimiter` (spaces out MusicBrainz calls) and a `Cache` (skips the
 * network entirely on a hit). Built once per process as a scoped `Layer` —
 * the `RateLimiter`'s scope is owned by the layer's lifetime.
 */
const AlbumCatalogLive = Layer.scoped(
	AlbumCatalog,
	Effect.gen(function* () {
		const limited = yield* RateLimiter.make({ limit: 1, interval: MIN_INTERVAL });
		const searchCache = yield* Cache.make({
			capacity: 200,
			timeToLive: CACHE_TTL,
			lookup: (query: string) => limited(provider.searchAlbums(query))
		});
		const albumCache = yield* Cache.make({
			capacity: 500,
			timeToLive: CACHE_TTL,
			lookup: (id: string) => limited(provider.getAlbum(id))
		});
		return {
			searchAlbums: (query: string) => {
				const key = query.trim().toLowerCase();
				return key ? searchCache.get(key) : Effect.succeed([]);
			},
			getAlbum: (id: string) => albumCache.get(id)
		};
	})
);

const runtime = ManagedRuntime.make(AlbumCatalogLive);

export function searchAlbums(query: string): Promise<Exit.Exit<AlbumRef[], CatalogError>> {
	return runtime.runPromiseExit(Effect.andThen(AlbumCatalog, (svc) => svc.searchAlbums(query)));
}

export function getAlbum(id: string): Promise<Exit.Exit<AlbumRef, CatalogError>> {
	return runtime.runPromiseExit(Effect.andThen(AlbumCatalog, (svc) => svc.getAlbum(id)));
}
