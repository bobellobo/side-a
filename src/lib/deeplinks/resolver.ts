/**
 * Deep-link resolver — a thin orchestrator over the per-platform plugins.
 *
 * The resolver holds a list of {@link DeepLinkPlugin}s and fans a plain
 * `{ artist, title }` query out to each: it collects the guaranteed tier-1
 * search links and, in parallel, the best-effort tier-2 exact links. It owns
 * *no* platform-specific logic — that all lives inside the plugins, so adding
 * or changing a target never touches this file.
 *
 * See `./types.ts` for the plugin contract and `./plugins/` for the targets.
 */

import { defaultPlugins } from './plugins';
import type {
	AlbumQuery,
	DeepLink,
	DeepLinkContext,
	DeepLinkPlugin,
	Platform
} from './types';

export type { AlbumQuery, DeepLink, DeepLinkContext, DeepLinkPlugin, Platform } from './types';
export { searchTerm } from './types';

export type DeepLinks = {
	/** Always populated — the tier-1 baseline for every platform. */
	search: DeepLink[];
	/** Best-effort exact links (tier 2+). May be empty. */
	exact: DeepLink[];
};

export type DeepLinkResolverOptions = {
	fetch?: typeof fetch;
	/** Storefront/region for platforms that take one (Apple). */
	country?: string;
	/** Override the plugin set (defaults to all wired platforms). */
	plugins?: DeepLinkPlugin[];
};

export class DeepLinkResolver {
	readonly #fetch: typeof fetch;
	readonly #country: string;
	readonly #plugins: DeepLinkPlugin[];

	constructor(opts: DeepLinkResolverOptions = {}) {
		this.#fetch = opts.fetch ?? fetch;
		this.#country = opts.country ?? 'us';
		this.#plugins = opts.plugins ?? defaultPlugins;
	}

	#context(): DeepLinkContext {
		return { fetch: this.#fetch, country: this.#country };
	}

	/** The wired platforms, in resolution order (for building UI affordances). */
	get platforms(): { platform: Platform; label: string }[] {
		return this.#plugins.map((p) => ({ platform: p.platform, label: p.label }));
	}

	/** Synchronous tier-1 links across every plugin — no network, never fails. */
	searchLinks(query: AlbumQuery): DeepLink[] {
		return this.#plugins.map((p) => p.searchLink(query));
	}

	/**
	 * Tier 2: best-effort exact links from every plugin that offers one.
	 * Individual failures are swallowed by the plugins; callers always have
	 * tier 1. Results preserve plugin order.
	 */
	async exactLinks(query: AlbumQuery): Promise<DeepLink[]> {
		const ctx = this.#context();
		const settled = await Promise.all(
			this.#plugins.map((p) => (p.exactLink ? p.exactLink(query, ctx) : Promise.resolve(undefined)))
		);
		return settled.filter((l): l is DeepLink => l !== undefined);
	}

	/** Resolve all tiers: guaranteed tier-1 search links + optional exacts. */
	async resolve(query: AlbumQuery): Promise<DeepLinks> {
		const [search, exact] = await Promise.all([
			Promise.resolve(this.searchLinks(query)),
			this.exactLinks(query)
		]);
		return { search, exact };
	}
}
