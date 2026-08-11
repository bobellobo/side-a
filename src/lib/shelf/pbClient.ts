/**
 * Real PocketBase SDK wiring — the one module that imports `pocketbase`.
 *
 * Everything else in the shelf layer depends only on the narrow `ShelfPbClient`
 * interface (`./pocketbase`) or the `ShelfStorage` seam (`./storage`), so the
 * concrete SDK stays isolated here and the rest stays unit-testable with stubs.
 *
 * The PocketBase base URL is configuration, never hardcoded: it comes from the
 * public env var `PUBLIC_POCKETBASE_URL` (an HTTPS origin fronted by the
 * captain's Caddy — see `docs/deployment/pocketbase.md`). When it is unset the
 * app has no remote backend and simply stays in anonymous local-only mode.
 *
 * Auth is token-based by construction: PocketBase's default `LocalAuthStore`
 * keeps the JWT in `localStorage`, which works inside a Capacitor WebView
 * (unlike cross-site cookies). Phase 5 can swap in a `@capacitor/preferences`
 * -backed store without touching callers.
 */
import PocketBase from 'pocketbase';
import { env } from '$env/dynamic/public';
import type { ShelfPbClient } from './pocketbase';
import { Data, Effect } from 'effect';
import { ShelfStorageError } from './storage';

/** Name of the env var holding the public HTTPS PocketBase URL. */
export const POCKETBASE_URL_ENV = 'PUBLIC_POCKETBASE_URL';

/**
 * Accept only an HTTPS origin (TLS is owned by Caddy in front of PocketBase),
 * with an escape hatch for `localhost`/loopback so a developer can point at a
 * plain-HTTP PocketBase running on their own machine.
 */
export function isValidPocketBaseUrl(url: string | undefined): url is string {
	if (!url) return false;
	let parsed: URL;
	try {
		parsed = new URL(url);
	} catch {
		return false;
	}
	if (parsed.protocol === 'https:') return true;
	const isLoopback =
		parsed.hostname === 'localhost' ||
		parsed.hostname === '127.0.0.1' ||
		parsed.hostname === '[::1]';
	return parsed.protocol === 'http:' && isLoopback;
}

/** The configured PocketBase URL, or `undefined` when unset/invalid. */
export const pocketBaseUrl = (): string | undefined => {
	const url = env[POCKETBASE_URL_ENV]?.trim();
	return isValidPocketBaseUrl(url) ? url : undefined;
}

/**
 * Create a real PocketBase client for the configured URL, or `null` when no
 * valid `PUBLIC_POCKETBASE_URL` is set (the app then runs local-only). Callers
 * treat `null` as "remote sync unavailable".
 */
export const createPocketBase = (url: string | undefined = pocketBaseUrl()): PocketBase | null =>
  !isValidPocketBaseUrl(url) ? null : new PocketBase(url);;

/** True for a PocketBase "no matching record" (404) error. */
const isNotFound = (err: unknown): boolean =>
  typeof err === 'object' && err !== null && 'status' in err && err.status === 404;


/** Internal-only signal for a 404 on `getFirstListItem`, caught before it escapes this module. */
export class RowNotFoundError extends Data.TaggedError('RowNotFoundError')<{}> {}

/**
 * Adapt a real PocketBase client to the narrow `ShelfPbClient` the storage
 * depends on. This is the single seam between the concrete SDK and the pure,
 * testable `PocketBaseShelfStorage`.
 */
export function toShelfPbClient(pb: PocketBase): ShelfPbClient {
	return {
		get authStore() {
			const record = pb.authStore.record;
			return { record: record ? { id: record.id } : null };
		},
    collection(name: string) {

			const service = pb.collection(name);
			return {
        getFirstListItem: (filter: string) => Effect.tryPromise({
          try: () => service.getFirstListItem(filter),
          catch: (cause) => isNotFound(cause) ?  new RowNotFoundError() :  new ShelfStorageError({ operation: 'load', message: 'PocketBase lookup failed', cause })
        }),
        create: (data) => Effect.tryPromise({
          try: () => service.create(data),
          catch: (cause) => new ShelfStorageError({ operation: 'save', message: 'PocketBase create failed', cause })
        }),
        update: (id, data) => Effect.tryPromise({
          try: () => service.update(id, data),
          catch: (cause) => new ShelfStorageError({ operation: 'save', message: 'PocketBase update failed', cause })
        })
			}
    }
  }
};
