import { describe, it, expect, vi } from 'vitest';
import { Effect } from 'effect';
import type { AlbumRef } from '../catalog/provider';
import type { ShelfItem } from './shelf';
import {
	PocketBaseShelfStorage,
	SHELVES_COLLECTION,
	type ShelfCollection,
	type ShelfPbClient,
	type ShelfRecord
} from './pocketbase';

const run = Effect.runPromise;

const item = (id: string): ShelfItem => ({
	ref: { id, artist: 'A', title: 'B', year: 2000 } as AlbumRef,
	addedAt: 1
});

/** A 404 the way the PocketBase SDK surfaces "no matching record". */
class NotFound extends Error {
	status = 404;
}

/**
 * In-memory stand-in for one PocketBase user's `shelves` rows. Records the
 * create/update calls so tests can assert upsert behavior without a server.
 */
function fakeClient(userId: string | null) {
	const rows: ShelfRecord[] = [];
	const calls = { create: 0, update: 0, getFirstListItem: 0 };
	let nextId = 1;

	const collection: ShelfCollection = {
		getFirstListItem: vi.fn(async () => {
			calls.getFirstListItem++;
			if (rows.length === 0) throw new NotFound('no rows');
			return rows[0];
		}),
		create: vi.fn(async (data) => {
			calls.create++;
			const row: ShelfRecord = { id: `row_${nextId++}`, items: data.items };
			rows.push(row);
			return row;
		}),
		update: vi.fn(async (id, data) => {
			calls.update++;
			const row = rows.find((r) => r.id === id);
			if (!row) throw new NotFound('missing');
			row.items = data.items;
			return row;
		})
	};

	const pb: ShelfPbClient = {
		authStore: { record: userId ? { id: userId } : null },
		collection: (name: string) => {
			expect(name).toBe(SHELVES_COLLECTION);
			return collection;
		}
	};

	return { pb, rows, calls };
}

describe('PocketBaseShelfStorage', () => {
	it('fails when there is no authenticated user', async () => {
		const { pb } = fakeClient(null);
		const storage = new PocketBaseShelfStorage(pb);
		await expect(run(storage.load())).rejects.toThrow(/no authenticated user/);
	});

	it('load returns [] when the user has no shelf row yet (404)', async () => {
		const { pb } = fakeClient('user_1');
		const storage = new PocketBaseShelfStorage(pb);
		expect(await run(storage.load())).toEqual([]);
	});

	it('load returns and sanitizes the stored items', async () => {
		const { pb, rows } = fakeClient('user_1');
		rows.push({ id: 'row_1', items: [item('mbid:1'), { junk: true }] });
		const storage = new PocketBaseShelfStorage(pb);
		expect((await run(storage.load())).map((i) => i.ref.id)).toEqual(['mbid:1']);
	});

	it('save creates the row on first write, then updates it', async () => {
		const { pb, rows, calls } = fakeClient('user_1');
		const storage = new PocketBaseShelfStorage(pb);

		await run(storage.save([item('mbid:1')]));
		expect(calls.create).toBe(1);
		expect(rows).toHaveLength(1);
		expect((rows[0].items as ShelfItem[]).map((i) => i.ref.id)).toEqual(['mbid:1']);

		await run(storage.save([item('mbid:1'), item('mbid:2')]));
		expect(calls.create).toBe(1); // no second row created
		expect(calls.update).toBe(1);
		expect((rows[0].items as ShelfItem[]).map((i) => i.ref.id)).toEqual(['mbid:1', 'mbid:2']);
	});

	it('save updates an existing row it discovers via lookup (no duplicate create)', async () => {
		const { pb, rows, calls } = fakeClient('user_1');
		rows.push({ id: 'row_1', items: [item('mbid:1')] });
		const storage = new PocketBaseShelfStorage(pb);

		await run(storage.save([item('mbid:9')]));
		expect(calls.create).toBe(0);
		expect(calls.update).toBe(1);
		expect(rows).toHaveLength(1);
		expect((rows[0].items as ShelfItem[]).map((i) => i.ref.id)).toEqual(['mbid:9']);
	});

	it('round-trips through load then save', async () => {
		const { pb } = fakeClient('user_1');
		const storage = new PocketBaseShelfStorage(pb);
		expect(await run(storage.load())).toEqual([]);
		await run(storage.save([item('mbid:1')]));
		expect((await run(storage.load())).map((i) => i.ref.id)).toEqual(['mbid:1']);
	});
});
