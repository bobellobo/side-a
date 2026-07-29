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

// Mocked results for the page's UI. The catalog backend (HttpAlbumProvider +
// albumRefToAlbum, see $lib/catalog) is wired up server-side; +page.svelte
// still needs to be switched over from this mock data to that provider.
export const mockAlbums: Album[] = [
	{
		id: '1',
		title: 'The Dark Side of the Moon',
		artist: 'Pink Floyd',
		year: 1973,
		cover: 'https://picsum.photos/seed/dark-side-of-the-moon/400'
	},
	{
		id: '2',
		title: 'Abbey Road',
		artist: 'The Beatles',
		year: 1969,
		cover: 'https://picsum.photos/seed/abbey-road/400'
	},
	{
		id: '3',
		title: 'Kind of Blue',
		artist: 'Miles Davis',
		year: 1959,
		cover: 'https://picsum.photos/seed/kind-of-blue/400'
	},
	{
		id: '4',
		title: 'Rumours',
		artist: 'Fleetwood Mac',
		year: 1977,
		cover: 'https://picsum.photos/seed/rumours/400'
	},
	{
		id: '5',
		title: 'To Pimp a Butterfly',
		artist: 'Kendrick Lamar',
		year: 2015,
		cover: 'https://picsum.photos/seed/to-pimp-a-butterfly/400'
	},
	{
		id: '6',
		title: 'In Rainbows',
		artist: 'Radiohead',
		year: 2007,
		cover: 'https://picsum.photos/seed/in-rainbows/400'
	}
];
