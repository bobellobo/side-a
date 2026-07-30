/**
 * Deep-link layer — shared types and the **pluggable per-platform contract**.
 *
 * Deep-linking into native streaming apps is orthogonal to *which* catalog
 * produced an album reference, so this layer knows nothing about
 * `AlbumProvider`/`AlbumRef` internals: it takes plain `{ artist, title }`.
 * Swapping the catalog must not touch this layer, and vice-versa.
 *
 * Every streaming target is an isolated {@link DeepLinkPlugin}. Adding or
 * changing a platform touches only that plugin — never the resolver, the
 * other plugins, or the UI (goal 6, roadmap Phase 3).
 *
 * Tiers, expressed **per plugin**:
 *   1. **Search deep link** built purely from artist + title. Zero deps,
 *      always works, never hits the network — the guaranteed baseline.
 *   2. **Exact link** (optional) resolved via a platform API, best-effort.
 *      A tier-2 miss or error must never break the tier-1 baseline.
 */

export type Platform = 'spotify' | 'appleMusic' | 'youtube';

export type DeepLink = {
	platform: Platform;
	/** `search` = tier-1 search link; `exact` = resolved album link. */
	kind: 'search' | 'exact';
	url: string;
};

export type AlbumQuery = {
	artist: string;
	title: string;
};

/** Ambient dependencies a plugin may need for tier-2 (network) work. */
export type DeepLinkContext = {
	/** Injectable `fetch` so tier-2 lookups are stubbable in tests. */
	fetch: typeof fetch;
	/** Storefront/region hint for platforms that take one (e.g. Apple). */
	country: string;
};

/**
 * One isolated plugin per streaming platform. A plugin must always provide a
 * tier-1 {@link searchLink}; tier-2 {@link exactLink} is optional and
 * best-effort. Keep all platform-specific URL shaping *inside* the plugin.
 */
export interface DeepLinkPlugin {
	readonly platform: Platform;
	/** Human-facing label for the "open in <platform>" affordance. */
	readonly label: string;
	/** Tier 1: synchronous search deep link — no network, never fails. */
	searchLink(query: AlbumQuery): DeepLink;
	/**
	 * Tier 2 (optional): best-effort exact album link via a platform API.
	 * Returns `undefined` on miss/error so callers always keep tier 1.
	 */
	exactLink?(query: AlbumQuery, ctx: DeepLinkContext): Promise<DeepLink | undefined>;
}

/** Build the shared search term used for tier-1 links across platforms. */
export function searchTerm({ artist, title }: AlbumQuery): string {
	return `${title} ${artist}`.trim();
}
