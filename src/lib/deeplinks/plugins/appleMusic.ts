import {
	searchTerm,
	type AlbumQuery,
	type DeepLink,
	type DeepLinkContext,
	type DeepLinkPlugin
} from '../types';

/** Minimal shape of an iTunes/Apple Search API album result. */
export type ItunesAlbumResult = {
	collectionViewUrl?: string;
};

export type ItunesResponse = {
	resultCount?: number;
	results?: ItunesAlbumResult[];
};

const ITUNES_BASE = 'https://itunes.apple.com';

/**
 * Build the exact Apple Music link from an iTunes Search API response.
 * Returns `undefined` when nothing usable is present (kept optional).
 */
export function appleExactFromItunes(data: ItunesResponse): DeepLink | undefined {
	const url = data.results?.[0]?.collectionViewUrl;
	if (!url) return undefined;
	// Drop the affiliate `uo=` query param for a clean canonical link.
	const clean = url
		.replace(/([?&])uo=\d+(&|$)/, (_m, p1, p2) => (p2 === '&' ? p1 : ''))
		.replace(/[?&]$/, '');
	return { platform: 'appleMusic', kind: 'exact', url: clean };
}

export type AppleMusicPluginOptions = {
	/** Override the iTunes Search API base (tests point this at a stub). */
	itunesBaseUrl?: string;
};

/**
 * Apple Music deep-link plugin — the only target with a live tier-2 path.
 *
 * Tier 1: a `music.apple.com/search` link (guaranteed, network-free).
 * Tier 2: a best-effort exact `collectionViewUrl` via the free iTunes Search
 * API (already in use, no new dep). Any miss/error degrades silently to
 * tier 1, so the baseline never breaks.
 */
export function createAppleMusicPlugin(opts: AppleMusicPluginOptions = {}): DeepLinkPlugin {
	const itunesBase = opts.itunesBaseUrl ?? ITUNES_BASE;
	return {
		platform: 'appleMusic',
		label: 'Apple Music',
		searchLink(query: AlbumQuery): DeepLink {
			const encoded = encodeURIComponent(searchTerm(query));
			return {
				platform: 'appleMusic',
				kind: 'search',
				url: `https://music.apple.com/us/search?term=${encoded}`
			};
		},
		async exactLink(query: AlbumQuery, ctx: DeepLinkContext): Promise<DeepLink | undefined> {
			const term = encodeURIComponent(searchTerm(query));
			const url = `${itunesBase}/search?term=${term}&entity=album&limit=1&country=${ctx.country}`;
			try {
				const res = await ctx.fetch(url, { headers: { Accept: 'application/json' } });
				if (!res.ok) return undefined;
				const data = (await res.json()) as ItunesResponse;
				return appleExactFromItunes(data);
			} catch {
				return undefined;
			}
		}
	};
}

/** Default Apple Music plugin against the public iTunes Search API. */
export const appleMusicPlugin = createAppleMusicPlugin();
