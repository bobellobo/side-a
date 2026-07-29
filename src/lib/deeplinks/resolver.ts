/**
 * Deep-link layer — deliberately **separate** from the album catalog.
 *
 * Deep-linking into native streaming apps is orthogonal to *which* catalog
 * produced an album reference, so this module knows nothing about
 * `AlbumProvider`/`AlbumRef` internals: it takes plain `{ artist, title }`.
 * Swapping the catalog must not touch this layer, and vice-versa.
 *
 * Tiers (see scout report):
 *   1. **Search deep links** into Spotify, Apple Music and YouTube built
 *      purely from artist + title. Zero deps, always work — the baseline.
 *   2. **Exact Apple Music link** via the free iTunes/Apple Search API
 *      (`collectionViewUrl`). Optional, best-effort, behind this resolver.
 *
 * Extension points (intentionally NOT implemented here):
 *   - exact Spotify / YouTube links (their own APIs, restricted);
 *   - Odesli/Songlink cross-platform mapping (rate/coverage limited).
 * Add these as additional resolvers/tiers without changing tier 1.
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

export type DeepLinks = {
	/** Always populated — the tier-1 baseline for every platform. */
	search: DeepLink[];
	/** Best-effort exact links (tier 2+). May be empty. */
	exact: DeepLink[];
};

function searchTerm({ artist, title }: AlbumQuery): string {
	return `${title} ${artist}`.trim();
}

/**
 * Tier 1: construct search deep links from artist + title.
 * These never break and require no id mapping.
 */
export function buildSearchLinks(query: AlbumQuery): DeepLink[] {
	const term = searchTerm(query);
	const encoded = encodeURIComponent(term);
	return [
		{ platform: 'spotify', kind: 'search', url: `https://open.spotify.com/search/${encoded}` },
		{
			platform: 'appleMusic',
			kind: 'search',
			url: `https://music.apple.com/us/search?term=${encoded}`
		},
		{ platform: 'youtube', kind: 'search', url: `https://music.youtube.com/search?q=${encoded}` }
	];
}

/** Minimal shape of an iTunes/Apple Search API album result. */
export type ItunesAlbumResult = {
	collectionViewUrl?: string;
};

export type ItunesResponse = {
	resultCount?: number;
	results?: ItunesAlbumResult[];
};

/**
 * Build the exact Apple Music link from an iTunes Search API response.
 * Returns `undefined` when nothing usable is present (kept optional).
 */
export function appleExactFromItunes(data: ItunesResponse): DeepLink | undefined {
	const url = data.results?.[0]?.collectionViewUrl;
	if (!url) return undefined;
	// Drop the affiliate `uo=` query param for a clean canonical link.
	const clean = url.replace(/([?&])uo=\d+(&|$)/, (_m, p1, p2) => (p2 === '&' ? p1 : '')).replace(/[?&]$/, '');
	return { platform: 'appleMusic', kind: 'exact', url: clean };
}

export type DeepLinkResolverOptions = {
	fetch?: typeof fetch;
	itunesBaseUrl?: string;
	/** Apple storefront country for exact lookups. */
	country?: string;
};

const ITUNES_BASE = 'https://itunes.apple.com';

export class DeepLinkResolver {
	readonly #fetch: typeof fetch;
	readonly #itunesBase: string;
	readonly #country: string;

	constructor(opts: DeepLinkResolverOptions = {}) {
		this.#fetch = opts.fetch ?? fetch;
		this.#itunesBase = opts.itunesBaseUrl ?? ITUNES_BASE;
		this.#country = opts.country ?? 'us';
	}

	/** Synchronous tier-1 links — no network, never fails. */
	searchLinks(query: AlbumQuery): DeepLink[] {
		return buildSearchLinks(query);
	}

	/**
	 * Tier 2: best-effort exact Apple Music link via the iTunes Search API.
	 * Returns `undefined` on miss/error — callers always have tier 1.
	 */
	async appleExact(query: AlbumQuery): Promise<DeepLink | undefined> {
		const term = encodeURIComponent(searchTerm(query));
		const url = `${this.#itunesBase}/search?term=${term}&entity=album&limit=1&country=${this.#country}`;
		try {
			const res = await this.#fetch(url, { headers: { Accept: 'application/json' } });
			if (!res.ok) return undefined;
			const data = (await res.json()) as ItunesResponse;
			return appleExactFromItunes(data);
		} catch {
			return undefined;
		}
	}

	/** Resolve all tiers: guaranteed tier-1 search links + optional exacts. */
	async resolve(query: AlbumQuery): Promise<DeepLinks> {
		const search = this.searchLinks(query);
		const apple = await this.appleExact(query);
		return { search, exact: apple ? [apple] : [] };
	}
}
