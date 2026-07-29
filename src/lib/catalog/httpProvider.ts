/**
 * Client-facing `AlbumProvider` that talks to side-a's own catalog
 * endpoints (`/api/catalog/*`) rather than an external API directly.
 *
 * This is what the UI uses. It keeps all query-shaping, rate-limiting and
 * caching server-side, and — because it implements the same interface —
 * the concrete catalog behind the endpoint can be swapped with no client
 * changes.
 */
import type { AlbumProvider, AlbumRef } from './provider';

export type HttpAlbumProviderOptions = {
	fetch?: typeof fetch;
	/** Base path for the catalog endpoints. */
	basePath?: string;
};

export class HttpAlbumProvider implements AlbumProvider {
	readonly #fetch: typeof fetch;
	readonly #base: string;

	constructor(opts: HttpAlbumProviderOptions = {}) {
		this.#fetch = opts.fetch ?? fetch;
		this.#base = opts.basePath ?? '/api/catalog';
	}

	async searchAlbums(query: string): Promise<AlbumRef[]> {
		if (!query.trim()) return [];
		const res = await this.#fetch(`${this.#base}/search?q=${encodeURIComponent(query)}`);
		if (!res.ok) throw new Error(`Catalog search failed: ${res.status}`);
		return (await res.json()) as AlbumRef[];
	}

	async getAlbum(id: string): Promise<AlbumRef> {
		const res = await this.#fetch(`${this.#base}/album?id=${encodeURIComponent(id)}`);
		if (!res.ok) throw new Error(`Catalog lookup failed: ${res.status}`);
		return (await res.json()) as AlbumRef;
	}
}
