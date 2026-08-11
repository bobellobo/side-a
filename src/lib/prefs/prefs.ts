/**
 * Pure user-preferences logic.
 *
 * Preferences are deliberately kept as a small, side-effect-free module in the
 * spirit of the shelf layer (`../shelf/shelf.ts`): plain data + pure helpers so
 * everything here is trivially unit-testable without a browser or a backend.
 * Persistence lives behind the swappable `PreferencesStorage` seam
 * (`./storage`) and the reactive wrapper is `./store.svelte`.
 *
 * The one preference today is the **preferred streaming platform**. It is
 * stored as a plain platform-id string (matching a deep-link `Platform` id like
 * `spotify`) so this module stays fully decoupled from the deep-link layer — it
 * never imports a plugin or the resolver. The UI feeds it into
 * {@link orderByPreferred} to reorder the resolver's "Open in…" links so the
 * user's platform leads; `null` means "no preference", which preserves the
 * default plugin ordering.
 */

/** A stored platform id (a deep-link `Platform`), or `null` for no preference. */
export type PreferredPlatform = string | null;

/** The full set of user preferences persisted locally. */
export type Preferences = {
	/** Preferred streaming platform id, or `null` to keep default ordering. */
	preferredPlatform: PreferredPlatform;
};

/** Preferences a fresh user starts from (no platform preference). */
export const DEFAULT_PREFERENCES: Preferences = { preferredPlatform: null };

/**
 * Structural validation over an already-parsed value so corrupt/foreign data
 * never crashes the UI (mirrors `sanitizeItems` in the shelf layer). Anything
 * that is not a non-empty string collapses to `null` (no preference).
 */
export function sanitizePreferences(data: unknown): Preferences {
	if (!data || typeof data !== 'object') return { ...DEFAULT_PREFERENCES };
	const value = (data as { preferredPlatform?: unknown }).preferredPlatform;
	return {
		preferredPlatform: typeof value === 'string' && value.length > 0 ? value : null
	};
}

/**
 * Stable reorder that puts the entries for the `preferred` platform first,
 * leaving every other entry in its original (plugin/default) order. Generic
 * over anything carrying a `platform` id so it works on tier-1 `DeepLink`s and
 * any future link shape alike. Pure: never mutates the input.
 *
 * When `preferred` is `null`/unknown, the list is returned unchanged (a copy),
 * which is exactly today's default "Open in…" ordering.
 */
export function orderByPreferred<T extends { platform: string }>(
	items: readonly T[],
	preferred: PreferredPlatform
): T[] {
  console.log(items);
  console.log(preferred);
	if (!preferred) return [...items];
	const leading = items.filter((item) => item.platform === preferred);
	const rest = items.filter((item) => item.platform !== preferred);
	return [...leading, ...rest];
}
