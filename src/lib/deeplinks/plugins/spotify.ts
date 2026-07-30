import { searchTerm, type AlbumQuery, type DeepLink, type DeepLinkPlugin } from '../types';

/**
 * Spotify deep-link plugin.
 *
 * Tier 1 only: an `open.spotify.com/search` link that hands off to the native
 * app (or web player) with the album pre-searched. Exact album links require
 * the authenticated Spotify Web API and stay an intentional extension point —
 * see the layer README / `docs/roadmap.md` (kept out of scope, no new deps).
 */
export const spotifyPlugin: DeepLinkPlugin = {
	platform: 'spotify',
	label: 'Spotify',
	searchLink(query: AlbumQuery): DeepLink {
		const encoded = encodeURIComponent(searchTerm(query));
		return { platform: 'spotify', kind: 'search', url: `https://open.spotify.com/search/${encoded}` };
	}
};
