import { describe, it, expect, vi } from 'vitest';
import { Effect } from 'effect';
import {
	MusicBrainzProvider,
	buildSearchQuery,
	escapeLucene,
	isCanonicalAlbum,
	rankReleaseGroups,
	formatArtistCredit,
	parseYear,
	toAlbumRef,
	type MbReleaseGroup,
	type MbSearchResponse
} from './musicbrainz';

/**
 * Fixture modelled on the scout report's real MusicBrainz response for
 * `Abbey Road` — the naive query surfaces bootlegs/remixes above the
 * canonical album, which the adapter's query-shaping must fix.
 */
const abbeyRoadGroups: MbReleaseGroup[] = [
	{
		id: 'aaaa0000-0000-0000-0000-000000000001',
		title: 'Abbey Road Companion',
		score: 100,
		'primary-type': 'Other',
		'secondary-types': [],
		'first-release-date': '2010-01-01',
		'artist-credit': [{ name: 'Various Artists' }]
	},
	{
		id: 'bbbb0000-0000-0000-0000-000000000002',
		title: 'Abbey Road Remix',
		score: 99,
		'primary-type': 'Album',
		'secondary-types': ['Remix'],
		'first-release-date': '2012-05-01',
		'artist-credit': [{ name: 'The Beatles' }]
	},
	{
		id: '9162580e-5df4-32de-80cc-f45a8d8a9b1d',
		title: 'Abbey Road',
		score: 100,
		'primary-type': 'Album',
		'secondary-types': [],
		'first-release-date': '1969-09-26',
		'artist-credit': [{ name: 'The Beatles' }]
	}
];

describe('query shaping', () => {
	it('escapes Lucene special characters', () => {
		expect(escapeLucene('AC/DC: Back!')).toBe('AC\\/DC\\: Back\\!');
	});

	it('constrains searches to primarytype:album', () => {
		expect(buildSearchQuery('Abbey Road Beatles')).toBe(
			'(Abbey Road Beatles) AND primarytype:album'
		);
	});
});

describe('canonical album filtering', () => {
	it('keeps studio albums with no secondary types', () => {
		expect(isCanonicalAlbum(abbeyRoadGroups[2])).toBe(true);
	});

	it('drops non-album primary types', () => {
		expect(isCanonicalAlbum(abbeyRoadGroups[0])).toBe(false);
	});

	it('drops albums carrying secondary types (remix/live/compilation)', () => {
		expect(isCanonicalAlbum(abbeyRoadGroups[1])).toBe(false);
	});
});

describe('rankReleaseGroups', () => {
	it('surfaces the canonical album first, dropping bootlegs/remixes', () => {
		const ranked = rankReleaseGroups(abbeyRoadGroups);
		expect(ranked).toHaveLength(1);
		expect(ranked[0].title).toBe('Abbey Road');
		expect(ranked[0].id).toBe('9162580e-5df4-32de-80cc-f45a8d8a9b1d');
	});

	it('prefers the earliest original release date on a score tie', () => {
		const groups: MbReleaseGroup[] = [
			{
				id: 'reissue',
				title: 'Album',
				score: 100,
				'primary-type': 'Album',
				'secondary-types': [],
				'first-release-date': '1990-01-01'
			},
			{
				id: 'original',
				title: 'Album',
				score: 100,
				'primary-type': 'Album',
				'secondary-types': [],
				'first-release-date': '1969-09-26'
			}
		];
		expect(rankReleaseGroups(groups)[0].id).toBe('original');
	});
});

describe('mapping helpers', () => {
	it('formats an artist-credit with join phrases', () => {
		expect(
			formatArtistCredit([
				{ name: 'Brian Eno', joinphrase: ' & ' },
				{ name: 'David Byrne' }
			])
		).toBe('Brian Eno & David Byrne');
	});

	it('parses the year from partial dates', () => {
		expect(parseYear('1969-09-26')).toBe(1969);
		expect(parseYear('1973')).toBe(1973);
		expect(parseYear(null)).toBe(0);
	});

	it('maps a release-group to a namespaced AlbumRef with the original year', () => {
		const ref = toAlbumRef(abbeyRoadGroups[2]);
		expect(ref).toEqual({
			id: 'mbid:9162580e-5df4-32de-80cc-f45a8d8a9b1d',
			title: 'Abbey Road',
			artist: 'The Beatles',
			year: 1969
		});
	});
});

describe('MusicBrainzProvider (stubbed fetch)', () => {
	it('requires a descriptive User-Agent', () => {
		expect(() => new MusicBrainzProvider({ userAgent: '' })).toThrow(/userAgent/);
	});

	it('returns the canonical Abbey Road album with year 1969 and a cover', async () => {
		const search: MbSearchResponse = { 'release-groups': abbeyRoadGroups };
		const fetchStub = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			const urlStr = typeof input === 'string' ? input : input.toString();
			if (init?.method === 'HEAD') {
				// Cover Art Archive: pretend art exists and redirected.
				return new Response(null, {
					status: 200,
					headers: { 'content-type': 'image/jpeg' }
				});
			}
			expect(urlStr).toContain('primarytype%3Aalbum');
			return new Response(JSON.stringify(search), {
				status: 200,
				headers: { 'content-type': 'application/json' }
			});
		}) as unknown as typeof fetch;

		const provider = new MusicBrainzProvider({ userAgent: 'test/1.0', fetch: fetchStub });
		const results = await Effect.runPromise(provider.searchAlbums('Abbey Road Beatles'));
		expect(results).toHaveLength(1);
		expect(results[0]).toMatchObject({
			id: 'mbid:9162580e-5df4-32de-80cc-f45a8d8a9b1d',
			title: 'Abbey Road',
			artist: 'The Beatles',
			year: 1969
		});
		expect(results[0].cover).toContain('9162580e-5df4-32de-80cc-f45a8d8a9b1d');
	});

	it('gracefully omits the cover when Cover Art Archive has none (404)', async () => {
		const search: MbSearchResponse = { 'release-groups': [abbeyRoadGroups[2]] };
		const fetchStub = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
			if (init?.method === 'HEAD') return new Response(null, { status: 404 });
			return new Response(JSON.stringify(search), {
				status: 200,
				headers: { 'content-type': 'application/json' }
			});
		}) as unknown as typeof fetch;

		const provider = new MusicBrainzProvider({ userAgent: 'test/1.0', fetch: fetchStub });
		const results = await Effect.runPromise(provider.searchAlbums('Abbey Road'));
		expect(results[0].cover).toBeUndefined();
	});

	it('rejects ids from other providers in getAlbum', async () => {
		const provider = new MusicBrainzProvider({ userAgent: 'test/1.0', fetch: vi.fn() as never });
		await expect(Effect.runPromise(provider.getAlbum('discogs:master:24047'))).rejects.toThrow(
			/cannot resolve/
		);
	});

	it('requests artist-credits on the getAlbum lookup so artist is populated', async () => {
		const fetchStub = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			if (init?.method === 'HEAD') return new Response(null, { status: 404 });
			expect(String(input)).toContain('inc=artist-credits');
			return new Response(JSON.stringify(abbeyRoadGroups[2]), {
				status: 200,
				headers: { 'content-type': 'application/json' }
			});
		}) as unknown as typeof fetch;

		const provider = new MusicBrainzProvider({ userAgent: 'test/1.0', fetch: fetchStub });
		const result = await Effect.runPromise(
			provider.getAlbum('mbid:9162580e-5df4-32de-80cc-f45a8d8a9b1d')
		);
		expect(result.artist).toBe('The Beatles');
	});
});
