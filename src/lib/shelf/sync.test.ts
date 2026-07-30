import { describe, it, expect } from 'vitest';
import type { AlbumRef } from '../catalog/provider';
import type { ShelfItem } from './shelf';
import { mergeShelves } from './sync';

const item = (id: string, addedAt: number): ShelfItem => ({
	ref: { id, artist: 'A', title: id, year: 2000 } as AlbumRef,
	addedAt
});

describe('mergeShelves', () => {
	it('unions two disjoint shelves, primary entries first', () => {
		const merged = mergeShelves([item('mbid:1', 10)], [item('mbid:2', 20)]);
		expect(merged.map((i) => i.ref.id)).toEqual(['mbid:1', 'mbid:2']);
	});

	it('dedupes by album id and keeps the earliest addedAt', () => {
		const merged = mergeShelves([item('mbid:1', 50)], [item('mbid:1', 10)]);
		expect(merged).toHaveLength(1);
		expect(merged[0].addedAt).toBe(10);
	});

	it('does not mutate its inputs', () => {
		const a = [item('mbid:1', 10)];
		const b = [item('mbid:1', 5), item('mbid:2', 20)];
		const before = JSON.stringify([a, b]);
		mergeShelves(a, b);
		expect(JSON.stringify([a, b])).toBe(before);
	});

	it('handles empty shelves on either side', () => {
		expect(mergeShelves([], [])).toEqual([]);
		expect(mergeShelves([item('mbid:1', 1)], [])).toHaveLength(1);
		expect(mergeShelves([], [item('mbid:1', 1)])).toHaveLength(1);
	});
});
