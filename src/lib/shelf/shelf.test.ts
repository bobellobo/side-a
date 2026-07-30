import { describe, it, expect } from 'vitest';
import type { AlbumRef } from '../catalog/provider';
import {
	addToShelf,
	removeFromShelf,
	isOnShelf,
	sortShelf,
	randomPick,
	type ShelfItem
} from './shelf';

const ref = (id: string, artist: string, title: string, year: number): AlbumRef => ({
	id,
	artist,
	title,
	year
});

const item = (
	id: string,
	artist: string,
	title: string,
	year: number,
	addedAt: number
): ShelfItem => ({ ref: ref(id, artist, title, year), addedAt });

describe('addToShelf / dedupe', () => {
	it('adds an album with its timestamp', () => {
		const next = addToShelf([], ref('mbid:1', 'Radiohead', 'In Rainbows', 2007), 1000);
		expect(next).toHaveLength(1);
		expect(next[0]).toEqual({
			ref: ref('mbid:1', 'Radiohead', 'In Rainbows', 2007),
			addedAt: 1000
		});
	});

	it('dedupes by provider-namespaced id (no duplicate entries)', () => {
		const first = addToShelf([], ref('mbid:1', 'Radiohead', 'In Rainbows', 2007), 1000);
		const second = addToShelf(first, ref('mbid:1', 'Radiohead', 'In Rainbows', 2007), 2000);
		expect(second).toHaveLength(1);
		expect(second[0].addedAt).toBe(1000);
	});

	it('does not mutate the input array', () => {
		const start: ShelfItem[] = [];
		addToShelf(start, ref('mbid:1', 'A', 'B', 2000), 1);
		expect(start).toHaveLength(0);
	});
});

describe('removeFromShelf', () => {
	it('removes the matching id and leaves the rest', () => {
		const items = [item('mbid:1', 'A', 'X', 2000, 1), item('mbid:2', 'B', 'Y', 2001, 2)];
		const next = removeFromShelf(items, 'mbid:1');
		expect(next).toHaveLength(1);
		expect(next[0].ref.id).toBe('mbid:2');
	});

	it('is a no-op for an unknown id', () => {
		const items = [item('mbid:1', 'A', 'X', 2000, 1)];
		expect(removeFromShelf(items, 'mbid:nope')).toHaveLength(1);
	});
});

describe('isOnShelf', () => {
	it('reports membership by id', () => {
		const items = [item('mbid:1', 'A', 'X', 2000, 1)];
		expect(isOnShelf(items, 'mbid:1')).toBe(true);
		expect(isOnShelf(items, 'mbid:2')).toBe(false);
	});
});

describe('sortShelf', () => {
	const items = [
		item('mbid:1', 'Miles Davis', 'Kind of Blue', 1959, 100),
		item('mbid:2', 'radiohead', 'In Rainbows', 2007, 300),
		item('mbid:3', 'The Beatles', 'Abbey Road', 1969, 200)
	];

	it('sorts by artist case-insensitively', () => {
		expect(sortShelf(items, 'artist').map((i) => i.ref.artist)).toEqual([
			'Miles Davis',
			'radiohead',
			'The Beatles'
		]);
	});

	it('sorts by title', () => {
		expect(sortShelf(items, 'title').map((i) => i.ref.title)).toEqual([
			'Abbey Road',
			'In Rainbows',
			'Kind of Blue'
		]);
	});

	it('sorts by release year, oldest first', () => {
		expect(sortShelf(items, 'year').map((i) => i.ref.year)).toEqual([1959, 1969, 2007]);
	});

	it('sorts by recently added, newest first', () => {
		expect(sortShelf(items, 'recent').map((i) => i.ref.id)).toEqual([
			'mbid:2',
			'mbid:3',
			'mbid:1'
		]);
	});

	it('does not mutate the input array', () => {
		const original = items.map((i) => i.ref.id);
		sortShelf(items, 'title');
		expect(items.map((i) => i.ref.id)).toEqual(original);
	});
});

describe('randomPick', () => {
	const items = [
		item('mbid:1', 'A', 'X', 2000, 1),
		item('mbid:2', 'B', 'Y', 2001, 2),
		item('mbid:3', 'C', 'Z', 2002, 3)
	];

	it('returns undefined for an empty shelf', () => {
		expect(randomPick([])).toBeUndefined();
	});

	it('uses the injected rng to select deterministically', () => {
		expect(randomPick(items, () => 0)?.ref.id).toBe('mbid:1');
		expect(randomPick(items, () => 0.5)?.ref.id).toBe('mbid:2');
		expect(randomPick(items, () => 0.999)?.ref.id).toBe('mbid:3');
	});

	it('stays in bounds when rng returns 1', () => {
		expect(randomPick(items, () => 1)?.ref.id).toBe('mbid:3');
	});
});
