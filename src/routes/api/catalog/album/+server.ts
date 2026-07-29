import { json, error } from '@sveltejs/kit';
import { getAlbum } from '$lib/server/catalog';
import type { RequestHandler } from './$types';

/** GET /api/catalog/album?id=<namespaced-id> → single AlbumRef (JSON). */
export const GET: RequestHandler = async ({ url }) => {
	const id = url.searchParams.get('id')?.trim() ?? '';
	if (!id) throw error(400, 'Missing required "id" query parameter');
	try {
		return json(await getAlbum(id));
	} catch (e) {
		throw error(502, `Album lookup failed: ${(e as Error).message}`);
	}
};
