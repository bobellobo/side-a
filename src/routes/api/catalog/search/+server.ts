import { json, error } from '@sveltejs/kit';
import { Cause, Exit, Option } from 'effect';
import { searchAlbums } from '$lib/server/catalog';
import type { RequestHandler } from './$types';

/** GET /api/catalog/search?q=<query> → ranked AlbumRef[] (JSON). */
export const GET: RequestHandler = async ({ url }) => {
	const q = url.searchParams.get('q')?.trim() ?? '';
	if (!q) return json([]);
	const exit = await searchAlbums(q);
	if (Exit.isSuccess(exit)) return json(exit.value);
	const failure = Option.getOrNull(Cause.failureOption(exit.cause));
	throw error(502, `Album catalog lookup failed: ${failure?.message ?? 'unknown error'}`);
};
