/**
 * Shared app context — the single set of long-lived stores/services the three
 * route sections (Shelf, Search, Settings) all read from.
 *
 * These are created once in `src/routes/+layout.svelte` (which persists across
 * client-side navigation) and handed down via Svelte context so state — the
 * hydrated shelf, the auth session, preferences — survives moving between
 * sections instead of resetting per page. Pages read it with
 * {@link getAppContext}; the layout is the one writer via {@link setAppContext}.
 */
import { getContext, setContext } from 'svelte';
import type { AlbumProvider } from './catalog/provider';
import type { DeepLinkResolver } from './deeplinks/resolver';
import type { PreferencesStore } from './prefs/store.svelte';
import type { SessionStore } from './shelf/session.svelte';
import type { ShelfStore } from './shelf/store.svelte';

export type AppContext = {
	/** Catalog provider the Search view queries. */
	provider: AlbumProvider;
	/** The personal library (browse/sort/dice/add/remove). */
	shelf: ShelfStore;
	/** Auth session driving the local ⇄ synced upgrade. */
	session: SessionStore;
	/** Local user preferences (preferred streaming platform). */
	prefs: PreferencesStore;
	/** Deep-link resolver for the shelf's "Open in…" affordance. */
	deepLinks: DeepLinkResolver;
};

const APP_CONTEXT_KEY = Symbol('side-a:app');

/** Publish the shared stores from the layout. Call once, during layout init. */
export function setAppContext(ctx: AppContext): void {
	setContext(APP_CONTEXT_KEY, ctx);
}

/** Read the shared stores from any descendant page/component. */
export function getAppContext(): AppContext {
	const ctx = getContext<AppContext | undefined>(APP_CONTEXT_KEY);
	if (!ctx) throw new Error('App context is missing — is this rendered under +layout.svelte?');
	return ctx;
}
