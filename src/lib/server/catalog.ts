/**
 * Server-side catalog wiring.
 *
 * The outbound MusicBrainz/CAA calls happen *here*, server-side, so we can:
 *   - send the descriptive User-Agent MusicBrainz requires,
 *   - honor the ~1 req/s rate limit (a small serialized throttle), and
 *   - add a simple in-memory cache,
 * without leaking query-shaping into the client. A concrete `AlbumProvider`
 * is instantiated once and reused by the SvelteKit endpoints.
 *
 * This keeps the provider swappable: to change catalogs, swap the provider
 * constructed here — nothing else (including the deep-link layer) changes.
 */
import { MusicBrainzProvider } from '$lib/catalog/musicbrainz';
import type { AlbumProvider, AlbumRef } from '$lib/catalog/provider';

// Descriptive User-Agent (MusicBrainz requirement). Update contact as needed.
const USER_AGENT = 'side-a/0.1 ( https://github.com/bobellobo/side-a )';

/** Minimum spacing between outbound MusicBrainz requests (~1 req/s). */
const MIN_INTERVAL_MS = 1100;

/** Cache entries for this long. */
const CACHE_TTL_MS = 5 * 60 * 1000;

/** Serialize outbound calls and space them out to respect the rate limit. */
function createThrottle(minIntervalMs: number) {
	let chain: Promise<unknown> = Promise.resolve();
	let last = 0;
	return function throttle<T>(task: () => Promise<T>): Promise<T> {
		const run = chain.then(async () => {
			const wait = last + minIntervalMs - Date.now();
			if (wait > 0) await new Promise((r) => setTimeout(r, wait));
			last = Date.now();
			return task();
		});
		// Keep the chain alive regardless of individual task failures.
		chain = run.then(
			() => undefined,
			() => undefined
		);
		return run;
	};
}

type CacheEntry<T> = { value: T; expires: number };

function createCache<T>(ttlMs: number) {
	const map = new Map<string, CacheEntry<T>>();
	return {
		get(key: string): T | undefined {
			const hit = map.get(key);
			if (!hit) return undefined;
			if (hit.expires < Date.now()) {
				map.delete(key);
				return undefined;
			}
			return hit.value;
		},
		set(key: string, value: T) {
			map.set(key, { value, expires: Date.now() + ttlMs });
		}
	};
}

const throttle = createThrottle(MIN_INTERVAL_MS);
const cache = createCache<AlbumRef[]>(CACHE_TTL_MS);

// Swap this line to change catalogs — the endpoints depend only on the
// `AlbumProvider` interface, never on the concrete provider.
const provider: AlbumProvider = new MusicBrainzProvider({ userAgent: USER_AGENT });

export async function searchAlbums(query: string): Promise<AlbumRef[]> {
	const key = `search:${query.trim().toLowerCase()}`;
	const cached = cache.get(key);
	if (cached) return cached;
	const results = await throttle(() => provider.searchAlbums(query));
	cache.set(key, results);
	return results;
}

export async function getAlbum(id: string): Promise<AlbumRef> {
	const key = `album:${id}`;
	const cached = cache.get(key);
	if (cached) return cached[0];
	const result = await throttle(() => provider.getAlbum(id));
	cache.set(key, [result]);
	return result;
}
