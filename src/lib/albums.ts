export type Album = {
	id: string;
	title: string;
	artist: string;
	year: number;
	cover: string;
};

// Mocked results for UI work. Will be replaced by a call to an open
// music catalog API (albums only) once the search backend is wired up.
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
