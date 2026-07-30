import { describe, it, expect, vi } from 'vitest';
import { DeepLinkResolver } from './resolver';
import type { AlbumQuery, DeepLink, DeepLinkContext, DeepLinkPlugin } from './types';
import type { ItunesResponse } from './plugins';

const query = { artist: 'The Beatles', title: 'Abbey Road' };

function itunesFetchStub(data: ItunesResponse): typeof fetch {
	return vi.fn(
		async () =>
			new Response(JSON.stringify(data), {
				status: 200,
				headers: { 'content-type': 'application/json' }
			})
	) as unknown as typeof fetch;
}

describe('DeepLinkResolver tier-1 search links', () => {
	it('fans the query out to every plugin for guaranteed search links', () => {
		const links = new DeepLinkResolver().searchLinks(query);
		const byPlatform = Object.fromEntries(links.map((l) => [l.platform, l]));

		expect(links).toHaveLength(3);
		expect(links.every((l) => l.kind === 'search')).toBe(true);
		expect(byPlatform.spotify.url).toBe(
			'https://open.spotify.com/search/Abbey%20Road%20The%20Beatles'
		);
		expect(byPlatform.appleMusic.url).toBe(
			'https://music.apple.com/us/search?term=Abbey%20Road%20The%20Beatles'
		);
		expect(byPlatform.youtube.url).toBe(
			'https://music.youtube.com/search?q=Abbey%20Road%20The%20Beatles'
		);
	});

	it('exposes the wired platforms with labels for the UI', () => {
		const platforms = new DeepLinkResolver().platforms;
		expect(platforms).toEqual([
			{ platform: 'spotify', label: 'Spotify' },
			{ platform: 'appleMusic', label: 'Apple Music' },
			{ platform: 'youtube', label: 'YouTube' }
		]);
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
		const resolver = new DeepLinkResolver({ fetch: itunesFetchStub(itunes) });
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

describe('DeepLinkResolver pluggability', () => {
	it('adds a new platform purely by supplying a plugin — no core changes', async () => {
		const bandcampSearch = vi.fn(
			(q: AlbumQuery): DeepLink => ({
				platform: 'spotify', // reuse an existing Platform id for typing in this test
				kind: 'search',
				url: `https://bandcamp.example/search?q=${encodeURIComponent(q.title)}`
			})
		);
		const fakePlugin: DeepLinkPlugin = {
			platform: 'spotify',
			label: 'Bandcamp',
			searchLink: bandcampSearch
		};

		const resolver = new DeepLinkResolver({ plugins: [fakePlugin] });
		const links = await resolver.resolve(query);

		expect(links.search).toEqual([
			{ platform: 'spotify', kind: 'search', url: 'https://bandcamp.example/search?q=Abbey%20Road' }
		]);
		expect(links.exact).toEqual([]);
		expect(resolver.platforms).toEqual([{ platform: 'spotify', label: 'Bandcamp' }]);
	});

	it('passes the injected fetch and country through the plugin context', async () => {
		const seen: { url: string; ctx: DeepLinkContext }[] = [];
		const plugin: DeepLinkPlugin = {
			platform: 'appleMusic',
			label: 'Apple Music',
			searchLink: () => ({ platform: 'appleMusic', kind: 'search', url: 'x' }),
			async exactLink(_q, ctx) {
				await ctx.fetch('https://probe.example');
				seen.push({ url: 'called', ctx });
				return { platform: 'appleMusic', kind: 'exact', url: 'https://exact.example' };
			}
		};
		const fetchStub = vi.fn(async () => new Response('ok')) as unknown as typeof fetch;

		const resolver = new DeepLinkResolver({ fetch: fetchStub, country: 'gb', plugins: [plugin] });
		const links = await resolver.exactLinks(query);

		expect(fetchStub).toHaveBeenCalledWith('https://probe.example');
		expect(seen[0].ctx.country).toBe('gb');
		expect(links).toEqual([{ platform: 'appleMusic', kind: 'exact', url: 'https://exact.example' }]);
	});
});
