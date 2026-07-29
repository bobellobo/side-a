import { json, error } from '@sveltejs/kit';
import { searchAlbums } from '$lib/server/catalog';
import type { RequestHandler } from './$types';

/** GET /api/catalog/search?q=<query> → ranked AlbumRef[] (JSON). */
export const GET: RequestHandler = async ({ url }) => {
	const q = url.searchParams.get('q')?.trim() ?? '';
	if (!q) return json([]);
	try {
		return json(await searchAlbums(q));
	} catch (e) {
		throw error(502, `Album catalog lookup failed: ${(e as Error).message}`);
	}
};
