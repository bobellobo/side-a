import { json, error } from '@sveltejs/kit';
import { Cause, Exit, Option } from 'effect';
import { getAlbum } from '$lib/server/catalog';
import type { RequestHandler } from './$types';

/** GET /api/catalog/album?id=<namespaced-id> → single AlbumRef (JSON). */
export const GET: RequestHandler = async ({ url }) => {
	const id = url.searchParams.get('id')?.trim() ?? '';
	if (!id) throw error(400, 'Missing required "id" query parameter');
	const exit = await getAlbum(id);
	if (Exit.isSuccess(exit)) return json(exit.value);
	const failure = Option.getOrNull(Cause.failureOption(exit.cause));
	throw error(502, `Album lookup failed: ${failure?.message ?? 'unknown error'}`);
};
