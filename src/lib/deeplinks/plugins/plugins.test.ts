import { describe, it, expect, vi } from 'vitest';
import { spotifyPlugin } from './spotify';
import { youtubePlugin } from './youtube';
import {
	createAppleMusicPlugin,
	appleMusicPlugin,
	appleExactFromItunes,
	type ItunesResponse
} from './appleMusic';
import type { DeepLinkContext } from '../types';

const query = { artist: 'The Beatles', title: 'Abbey Road' };

function ctx(fetchImpl: typeof fetch, country = 'us'): DeepLinkContext {
	return { fetch: fetchImpl, country };
}

describe('tier-1 plugin search links', () => {
	it('spotify builds an encoded open.spotify.com search link', () => {
		expect(spotifyPlugin.searchLink(query)).toEqual({
			platform: 'spotify',
			kind: 'search',
			url: 'https://open.spotify.com/search/Abbey%20Road%20The%20Beatles'
		});
	});

	it('youtube builds an encoded music.youtube.com search link', () => {
		expect(youtubePlugin.searchLink(query)).toEqual({
			platform: 'youtube',
			kind: 'search',
			url: 'https://music.youtube.com/search?q=Abbey%20Road%20The%20Beatles'
		});
	});

	it('apple builds an encoded music.apple.com search link', () => {
		expect(appleMusicPlugin.searchLink(query)).toEqual({
			platform: 'appleMusic',
			kind: 'search',
			url: 'https://music.apple.com/us/search?term=Abbey%20Road%20The%20Beatles'
		});
	});

	it('percent-encodes reserved characters in the term', () => {
		const link = spotifyPlugin.searchLink({ artist: 'AC/DC', title: 'Back in Black' });
		expect(link.url).toContain('AC%2FDC');
	});

	it('tier-1-only plugins expose no exactLink', () => {
		expect(spotifyPlugin.exactLink).toBeUndefined();
		expect(youtubePlugin.exactLink).toBeUndefined();
	});
});

describe('appleExactFromItunes', () => {
	it('extracts collectionViewUrl and strips the affiliate uo param', () => {
		const data: ItunesResponse = {
			resultCount: 1,
			results: [
				{ collectionViewUrl: 'https://music.apple.com/us/album/abbey-road-2019-mix/1474815798?uo=4' }
			]
		};
		expect(appleExactFromItunes(data)).toEqual({
			platform: 'appleMusic',
			kind: 'exact',
			url: 'https://music.apple.com/us/album/abbey-road-2019-mix/1474815798'
		});
	});

	it('returns undefined when there is no result', () => {
		expect(appleExactFromItunes({ resultCount: 0, results: [] })).toBeUndefined();
	});
});

describe('apple music tier-2 exactLink', () => {
	it('resolves an exact link and queries the injected itunes base with the country', async () => {
		const itunes: ItunesResponse = {
			resultCount: 1,
			results: [{ collectionViewUrl: 'https://music.apple.com/us/album/abbey-road/1474815798?uo=4' }]
		};
		const fetchStub = vi.fn(
			async () =>
				new Response(JSON.stringify(itunes), {
					status: 200,
					headers: { 'content-type': 'application/json' }
				})
		) as unknown as typeof fetch;

		const plugin = createAppleMusicPlugin({ itunesBaseUrl: 'https://itunes.test' });
		const link = await plugin.exactLink!(query, ctx(fetchStub, 'gb'));

		expect(link).toMatchObject({ platform: 'appleMusic', kind: 'exact' });
		const calledUrl = (fetchStub as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0] as string;
		expect(calledUrl).toContain('https://itunes.test/search?');
		expect(calledUrl).toContain('country=gb');
		expect(calledUrl).toContain('entity=album');
	});

	it('returns undefined on a non-ok response', async () => {
		const fetchStub = vi.fn(
			async () => new Response('nope', { status: 500 })
		) as unknown as typeof fetch;
		const plugin = createAppleMusicPlugin();
		expect(await plugin.exactLink!(query, ctx(fetchStub))).toBeUndefined();
	});

	it('returns undefined when fetch throws (never breaks tier 1)', async () => {
		const fetchStub = vi.fn(async () => {
			throw new Error('network down');
		}) as unknown as typeof fetch;
		const plugin = createAppleMusicPlugin();
		expect(await plugin.exactLink!(query, ctx(fetchStub))).toBeUndefined();
	});
});
