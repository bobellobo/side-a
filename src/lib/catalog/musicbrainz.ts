/**
 * MusicBrainz (+ Cover Art Archive) implementation of `AlbumProvider`.
 *
 * MusicBrainz uses **release-groups** as the album-level abstraction — a
 * release-group is "the album" regardless of pressing/edition, which is
 * exactly side-a's notion of an album reference.
 *
 * All the provider-specific messiness lives *inside this adapter* so the
 * `AlbumProvider` interface stays clean:
 *   - query-shaping / ranking (constrain to `primarytype:album`, drop
 *     entries carrying secondary-types, prefer official) — see
 *     {@link rankReleaseGroups};
 *   - `first-release-date` → accurate original release *year*;
 *   - artwork via a *second* call to Cover Art Archive keyed by the
 *     release-group MBID, treated as **optional** (gracefully absent).
 *
 * Networking is injectable (`fetch`) so this is unit-testable against
 * fixtures without live calls. In production it runs server-side (behind
 * a SvelteKit endpoint that adds the ~1 req/s throttle + cache and a
 * descriptive User-Agent, which MusicBrainz requires).
 */
import type { AlbumProvider, AlbumRef } from './provider';
import { parseProviderId } from './provider';

export const MB_PROVIDER = 'mbid';

/** Minimal shape of a MusicBrainz release-group we care about. */
export type MbReleaseGroup = {
	id: string;
	title: string;
	score?: number;
	'primary-type'?: string | null;
	'secondary-types'?: string[] | null;
	'first-release-date'?: string | null;
	'artist-credit'?: Array<{ name: string; joinphrase?: string }> | null;
};

export type MbSearchResponse = {
	'release-groups'?: MbReleaseGroup[];
};

/** Escape Lucene special chars in the user's free-text query. */
export function escapeLucene(query: string): string {
	return query.replace(/[+\-!(){}[\]^"~*?:\\/&|]/g, '\\$&');
}

/**
 * Shape the search query so canonical albums rank correctly.
 * We constrain to `primarytype:album`; secondary-type / official filtering
 * happens on the results in {@link rankReleaseGroups}.
 */
export function buildSearchQuery(query: string): string {
	const escaped = escapeLucene(query.trim());
	return `(${escaped}) AND primarytype:album`;
}

/** True when the release-group is a canonical studio album (no secondary types). */
export function isCanonicalAlbum(rg: MbReleaseGroup): boolean {
	const primary = (rg['primary-type'] ?? '').toLowerCase();
	const secondary = rg['secondary-types'] ?? [];
	return primary === 'album' && secondary.length === 0;
}

/**
 * Rank release-group search results: keep only canonical albums, then sort
 * by MusicBrainz relevance score (desc), breaking ties by earliest original
 * release date (the canonical original pressing, not a reissue).
 *
 * This is the query-shaping fix from the scout report kept *inside* the
 * adapter so the `AlbumProvider` interface stays provider-agnostic.
 */
export function rankReleaseGroups(groups: MbReleaseGroup[]): MbReleaseGroup[] {
	return groups
		.filter(isCanonicalAlbum)
		.sort((a, b) => {
			const scoreDiff = (b.score ?? 0) - (a.score ?? 0);
			if (scoreDiff !== 0) return scoreDiff;
			return (a['first-release-date'] ?? '9999').localeCompare(b['first-release-date'] ?? '9999');
		});
}

/** Join a MusicBrainz artist-credit array into a display string. */
export function formatArtistCredit(credit: MbReleaseGroup['artist-credit']): string {
	if (!credit || credit.length === 0) return 'Unknown Artist';
	return credit.map((c) => c.name + (c.joinphrase ?? '')).join('');
}

/** Parse the year out of a MusicBrainz partial date (`YYYY`, `YYYY-MM`, `YYYY-MM-DD`). */
export function parseYear(date: string | null | undefined): number {
	if (!date) return 0;
	const match = /^(\d{4})/.exec(date);
	return match ? Number(match[1]) : 0;
}

/** Map a ranked release-group to a provider-agnostic `AlbumRef` (no cover yet). */
export function toAlbumRef(rg: MbReleaseGroup): AlbumRef {
	return {
		id: `${MB_PROVIDER}:${rg.id}`,
		title: rg.title,
		artist: formatArtistCredit(rg['artist-credit']),
		year: parseYear(rg['first-release-date'])
	};
}

export type MusicBrainzProviderOptions = {
	/** Descriptive User-Agent — MusicBrainz requires one on every request. */
	userAgent: string;
	/** Injectable fetch (default: global fetch). */
	fetch?: typeof fetch;
	mbBaseUrl?: string;
	caaBaseUrl?: string;
	/** Cap search results before the (optional) artwork lookups. */
	searchLimit?: number;
};

const MB_BASE = 'https://musicbrainz.org/ws/2';
const CAA_BASE = 'https://coverartarchive.org';

export class MusicBrainzProvider implements AlbumProvider {
	readonly #fetch: typeof fetch;
	readonly #userAgent: string;
	readonly #mbBase: string;
	readonly #caaBase: string;
	readonly #limit: number;

	constructor(opts: MusicBrainzProviderOptions) {
		if (!opts.userAgent) throw new Error('MusicBrainzProvider requires a descriptive userAgent');
		this.#fetch = opts.fetch ?? fetch;
		this.#userAgent = opts.userAgent;
		this.#mbBase = opts.mbBaseUrl ?? MB_BASE;
		this.#caaBase = opts.caaBaseUrl ?? CAA_BASE;
		this.#limit = opts.searchLimit ?? 8;
	}

	async #mbGet<T>(path: string): Promise<T> {
		const res = await this.#fetch(`${this.#mbBase}${path}`, {
			headers: { 'User-Agent': this.#userAgent, Accept: 'application/json' }
		});
		if (!res.ok) {
			throw new Error(`MusicBrainz request failed: ${res.status} ${res.statusText}`);
		}
		return (await res.json()) as T;
	}

	/**
	 * Resolve Cover Art Archive front artwork for a release-group MBID.
	 * Returns `undefined` when there is no artwork (404) or any error —
	 * cover art is always optional.
	 */
	async #coverFor(mbid: string): Promise<string | undefined> {
		const url = `${this.#caaBase}/release-group/${mbid}/front-500`;
		try {
			const res = await this.#fetch(url, { method: 'HEAD', redirect: 'follow' });
			if (res.ok) return res.url || url;
			return undefined;
		} catch {
			return undefined;
		}
	}

	async searchAlbums(query: string): Promise<AlbumRef[]> {
		if (!query.trim()) return [];
		const q = encodeURIComponent(buildSearchQuery(query));
		const data = await this.#mbGet<MbSearchResponse>(
			`/release-group?query=${q}&fmt=json&limit=25`
		);
		const ranked = rankReleaseGroups(data['release-groups'] ?? []).slice(0, this.#limit);
		return Promise.all(
			ranked.map(async (rg) => {
				const ref = toAlbumRef(rg);
				const cover = await this.#coverFor(rg.id);
				return cover ? { ...ref, cover } : ref;
			})
		);
	}

	async getAlbum(id: string): Promise<AlbumRef> {
		const { provider, localId } = parseProviderId(id);
		if (provider !== MB_PROVIDER) {
			throw new Error(`MusicBrainzProvider cannot resolve id from provider "${provider}"`);
		}
		const rg = await this.#mbGet<MbReleaseGroup>(
			`/release-group/${localId}?fmt=json&inc=artist-credits`
		);
		const ref = toAlbumRef(rg);
		const cover = await this.#coverFor(localId);
		return cover ? { ...ref, cover } : ref;
	}
}
