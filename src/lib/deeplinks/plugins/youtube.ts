import { searchTerm, type AlbumQuery, type DeepLink, type DeepLinkPlugin } from '../types';

/**
 * YouTube (Music) deep-link plugin.
 *
 * Tier 1 only: a `music.youtube.com/search` link. Exact links would need the
 * YouTube Data API (quota-limited, keyed) and remain an intentional extension
 * point — see `docs/roadmap.md`. No new deps here.
 */
export const youtubePlugin: DeepLinkPlugin = {
	platform: 'youtube',
	label: 'YouTube',
	searchLink(query: AlbumQuery): DeepLink {
		const encoded = encodeURIComponent(searchTerm(query));
		return { platform: 'youtube', kind: 'search', url: `https://music.youtube.com/search?q=${encoded}` };
	}
};
