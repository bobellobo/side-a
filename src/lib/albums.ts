import type { AlbumRef } from './catalog/provider';

export type Album = {
	id: string;
	title: string;
	artist: string;
	year: number;
	cover: string;
};

/**
 * Adapt a provider-agnostic `AlbumRef` (from any `AlbumProvider`) into the
 * UI's `Album` shape. Cover art is optional on `AlbumRef`, so fall back to
 * a deterministic placeholder when absent.
 */
export function albumRefToAlbum(ref: AlbumRef): Album {
	return {
		id: ref.id,
		title: ref.title,
		artist: ref.artist,
		year: ref.year,
		cover:
			ref.cover ??
			`https://picsum.photos/seed/${encodeURIComponent(ref.id)}/400`
	};
}

// Search results and the shelf are driven by the real catalog now:
// the Shelf and Search routes consume the shared `HttpAlbumProvider`
// (see $lib/catalog, instantiated once in +layout.svelte) and adapt
// each `AlbumRef` with `albumRefToAlbum` above.
