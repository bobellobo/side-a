import { describe, it, expect } from 'vitest';
import { Effect } from 'effect';
import { CatalogError, type AlbumProvider, type AlbumRef } from './provider';
import { AlbumCatalog, layerFromProvider } from './service';

const ref: AlbumRef = { id: 'mbid:1', title: 'T', artist: 'A', year: 2000 };

function run<A>(effect: Effect.Effect<A, CatalogError, AlbumCatalog>, provider: AlbumProvider) {
	return Effect.runPromise(Effect.provide(effect, layerFromProvider(provider)));
}

describe('layerFromProvider', () => {
	it('forwards a successful searchAlbums through the Layer', async () => {
		const provider: AlbumProvider = {
			searchAlbums: (q) => Effect.succeed(q ? [ref] : []),
			getAlbum: (id) => Effect.succeed({ ...ref, id })
		};
		const result = await run(
			Effect.andThen(AlbumCatalog, (svc) => svc.searchAlbums('query')),
			provider
		);
		expect(result).toEqual([ref]);
	});

	it('forwards a successful getAlbum through the Layer', async () => {
		const provider: AlbumProvider = {
			searchAlbums: () => Effect.succeed([]),
			getAlbum: (id) => Effect.succeed({ ...ref, id })
		};
		const result = await run(
			Effect.andThen(AlbumCatalog, (svc) => svc.getAlbum('mbid:2')),
			provider
		);
		expect(result).toEqual({ ...ref, id: 'mbid:2' });
	});

	it('rejects with the same error message the provider failed with', async () => {
		const boom = new CatalogError({ message: 'catalog down' });
		const provider: AlbumProvider = {
			searchAlbums: () => Effect.fail(boom),
			getAlbum: () => Effect.fail(boom)
		};
		await expect(
			run(Effect.andThen(AlbumCatalog, (svc) => svc.searchAlbums('q')), provider)
		).rejects.toThrow('catalog down');
	});
});
