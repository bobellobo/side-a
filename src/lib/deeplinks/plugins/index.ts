import type { DeepLinkPlugin } from '../types';
import { spotifyPlugin } from './spotify';
import { appleMusicPlugin } from './appleMusic';
import { youtubePlugin } from './youtube';

/**
 * The default plugin set wired into the app. Adding a platform is a matter of
 * writing a new plugin module and appending it here — no other file changes.
 * Ordered easiest-first (roadmap): tier-1-only Spotify/YouTube, then the
 * Apple plugin that also carries the best-effort tier-2 exact path.
 */
export const defaultPlugins: DeepLinkPlugin[] = [spotifyPlugin, appleMusicPlugin, youtubePlugin];

export { spotifyPlugin } from './spotify';
export { youtubePlugin } from './youtube';
export {
	appleMusicPlugin,
	createAppleMusicPlugin,
	appleExactFromItunes,
	type ItunesResponse,
	type ItunesAlbumResult,
	type AppleMusicPluginOptions
} from './appleMusic';
