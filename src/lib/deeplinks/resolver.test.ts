import { describe, it, expect, vi } from 'vitest';
import {
	DeepLinkResolver,
	appleExactFromItunes,
	buildSearchLinks,
	type ItunesResponse
} from './resolver';

const query = { artist: 'The Beatles', title: 'Abbey Road' };

describe('tier-1 search links', () => {
	it('builds encoded search deep links for all three platforms', () => {
		const links = buildSearchLinks(query);
		const byPlatform = Object.fromEntries(links.map((l) => [l.platform, l]));

		expect(links).toHaveLength(3);
		expect(links.every((l) => l.kind === 'search')).toBe(true);
		expect(byPlatform.spotify.url).toBe('https://open.spotify.com/search/Abbey%20Road%20The%20Beatles');
		expect(byPlatform.appleMusic.url).toBe(
			'https://music.apple.com/us/search?term=Abbey%20Road%20The%20Beatles'
		);
		expect(byPlatform.youtube.url).toBe(
			'https://music.youtube.com/search?q=Abbey%20Road%20The%20Beatles'
		);
	});

	it('percent-encodes reserved characters in the term', () => {
		const links = buildSearchLinks({ artist: 'AC/DC', title: 'Back in Black' });
		expect(links[0].url).toContain('AC%2FDC');
	});
});

describe('tier-2 Apple Music exact link', () => {
	it('extracts collectionViewUrl and strips the affiliate uo param', () => {
		const data: ItunesResponse = {
			resultCount: 1,
			results: [
				{
					collectionViewUrl:
						'https://music.apple.com/us/album/abbey-road-2019-mix/1474815798?uo=4'
				}
			]
		};
		const link = appleExactFromItunes(data);
		expect(link).toEqual({
			platform: 'appleMusic',
			kind: 'exact',
			url: 'https://music.apple.com/us/album/abbey-road-2019-mix/1474815798'
		});
	});

	it('returns undefined when there is no result', () => {
		expect(appleExactFromItunes({ resultCount: 0, results: [] })).toBeUndefined();
	});
});

describe('DeepLinkResolver.resolve', () => {
	it('always returns tier-1 links and attaches an exact Apple link when available', async () => {
		const itunes: ItunesResponse = {
			resultCount: 1,
			results: [
				{ collectionViewUrl: 'https://music.apple.com/us/album/abbey-road/1474815798?uo=4' }
			]
		};
		const fetchStub = vi.fn(
			async () =>
				new Response(JSON.stringify(itunes), {
					status: 200,
					headers: { 'content-type': 'application/json' }
				})
		) as unknown as typeof fetch;

		const resolver = new DeepLinkResolver({ fetch: fetchStub });
		const links = await resolver.resolve(query);

		expect(links.search).toHaveLength(3);
		expect(links.exact).toHaveLength(1);
		expect(links.exact[0]).toMatchObject({ platform: 'appleMusic', kind: 'exact' });
	});

	it('degrades to tier-1 only when the iTunes lookup fails', async () => {
		const fetchStub = vi.fn(async () => {
			throw new Error('network down');
		}) as unknown as typeof fetch;

		const resolver = new DeepLinkResolver({ fetch: fetchStub });
		const links = await resolver.resolve(query);

		expect(links.search).toHaveLength(3);
		expect(links.exact).toHaveLength(0);
	});
});
