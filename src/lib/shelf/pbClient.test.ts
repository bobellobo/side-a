import { describe, it, expect, vi } from 'vitest';
import type PocketBase from 'pocketbase';
import { isValidPocketBaseUrl, toShelfPbClient } from './pbClient';

describe('isValidPocketBaseUrl', () => {
	it('accepts https origins', () => {
		expect(isValidPocketBaseUrl('https://pb.example.com')).toBe(true);
		expect(isValidPocketBaseUrl('https://pb.example.com:8090')).toBe(true);
	});

	it('accepts http only for loopback (local dev)', () => {
		expect(isValidPocketBaseUrl('http://localhost:8090')).toBe(true);
		expect(isValidPocketBaseUrl('http://127.0.0.1:8090')).toBe(true);
	});

	it('rejects plain http on a real host, and junk/empty', () => {
		expect(isValidPocketBaseUrl('http://pb.example.com')).toBe(false);
		expect(isValidPocketBaseUrl('not a url')).toBe(false);
		expect(isValidPocketBaseUrl('')).toBe(false);
		expect(isValidPocketBaseUrl(undefined)).toBe(false);
	});
});

describe('toShelfPbClient', () => {
	it('adapts a PocketBase client to the narrow ShelfPbClient shape', async () => {
		const service = {
			getFirstListItem: vi.fn(async () => ({ id: 'row_1', items: [] })),
			create: vi.fn(async () => ({ id: 'row_2' })),
			update: vi.fn(async () => ({ id: 'row_1' }))
		};
		const fakePb = {
			authStore: { record: { id: 'user_1', email: 'a@b.c' } },
			collection: vi.fn(() => service)
		} as unknown as PocketBase;

		const client = toShelfPbClient(fakePb);
		expect(client.authStore.record).toEqual({ id: 'user_1' });

		const col = client.collection('shelves');
		await col.getFirstListItem('user = "user_1"');
		expect(service.getFirstListItem).toHaveBeenCalledWith('user = "user_1"');
	});

	it('maps a signed-out authStore to a null record', () => {
		const fakePb = {
			authStore: { record: null },
			collection: vi.fn()
		} as unknown as PocketBase;
		expect(toShelfPbClient(fakePb).authStore.record).toBeNull();
	});
});
