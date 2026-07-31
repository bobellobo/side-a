# Project agent memory

This file is the project's committed home for project-intrinsic agent knowledge: build, test, release, architecture, and sharp-edge notes that should travel with the code.

- SvelteKit + TypeScript + Vite, package manager is **pnpm**. Key commands: `pnpm check` (types/svelte-check), `pnpm test` (vitest, unit tests colocated as `*.test.ts`), `pnpm build`.

## Data layer architecture

side-a curates album *references* (not tracks). Two deliberately **decoupled** layers:

- **Catalog** (`src/lib/catalog/`): swappable `AlbumProvider` interface (`provider.ts`) yielding `AlbumRef` (provider-namespaced id like `mbid:<uuid>`). `MusicBrainzProvider` (`musicbrainz.ts`) is the primary impl — MusicBrainz release-groups + Cover Art Archive; all query-shaping/ranking (`primarytype:album`, drop secondary-types, earliest original date) stays *inside* the adapter. Outbound calls run server-side via `src/lib/server/catalog.ts` (User-Agent, ~1 req/s throttle, in-memory cache) exposed at `/api/catalog/search` and `/api/catalog/album`. The UI uses `HttpAlbumProvider` (`httpProvider.ts`) against those endpoints.
- **Deep links** (`src/lib/deeplinks/`): pluggable per-platform layer, independent of the catalog — takes plain `{ artist, title }`, never `AlbumRef`/`AlbumProvider`. `types.ts` defines the `DeepLinkPlugin` contract (tier-1 `searchLink`, optional best-effort tier-2 `exactLink`); each target is an isolated plugin under `plugins/` (Spotify, YouTube = tier-1 only; Apple Music also carries the iTunes-Search exact path). `plugins/index.ts` (`defaultPlugins`) is the single wiring point — add a platform by adding a plugin there, touching nothing else. `resolver.ts` `DeepLinkResolver` is a thin orchestrator (owns no platform logic) that fans a query across plugins; inject `fetch`/`plugins` to test. The Shelf route hangs it off a selected shelf item (“Open in…” surfaces real anchor deep links; exact upgrades tier-1 in place). Tier-1 links stay guaranteed/network-free; tier-2 misses degrade silently. **Preferred-platform ordering is applied at the UI/orchestration layer only** (the Shelf page reorders the resolver's returned links via the pure `orderByPreferred`, see Preferences) — never by editing the plugin contract or resolver internals. Swapping the catalog must not touch this layer, and vice-versa.

Extension points left open (not yet built): Discogs provider, Odesli, exact Spotify/YouTube links (their APIs are keyed/restricted — kept out to avoid new deps). Background/rationale: scout report at `/home/tito/agent-workspace/data/sidea-api-a1/report.md`.

## Shelf (personal library) — Phase 2 + Phase 4 sync

The curated library lives in `src/lib/shelf/`, also **decoupled** from the catalog:

- **Pure logic** (`shelf.ts`): `ShelfItem` (`{ ref: AlbumRef, addedAt }`), add/remove/dedupe (by provider id), `sortShelf` (artist/title/year/recent), `randomPick(items, rng)`. All side-effect-free and unit-tested (`shelf.test.ts`). **Frozen contract — do not modify** (its invariants are relied on across the layer).
- **Persistence seam** (`storage.ts`): swappable **async** `ShelfStorage` interface (`load()`/`save()` return `Promise` — a remote backend does network I/O and the seam must not leak which impl is behind it) with `LocalStorageShelfStorage` (browser) + `MemoryShelfStorage` (SSR/tests); `createShelfStorage()` picks by env. `sanitizeItems` is the shared structural guard reused by every backend on data from disk/network.
- **Remote backend (Phase 4)** — `PocketBaseShelfStorage` (`pocketbase.ts`) is the durable, cross-device impl behind the same seam. It depends only on a narrow injected `ShelfPbClient` (so it's unit-tested with a stub, never a live server); the real SDK is isolated in `pbClient.ts` (`createPocketBase`/`toShelfPbClient`, base URL from `PUBLIC_POCKETBASE_URL` — HTTPS, or unset ⇒ local-only). **Data model:** one owner-scoped `shelves` row per user (`user` relation + `items` JSON holding the whole `ShelfItem[]`); the shelf is tiny, so it is deliberately a single JSON blob, **not** normalized per-album. Server schema/rules the code expects are the authoritative runbook `docs/deployment/pocketbase.md` — keep code and doc in lockstep.
- **Auth** — token-based (PocketBase `authStore`, Capacitor-WebView-safe; no cookie sessions). Reactive `SessionStore` (`session.svelte.ts`) wraps the client: email/password is the guaranteed tier-1 path; OAuth is a scaffolded tier-2 (`signInWithOAuth`). Auth collection is `users`.
- **Reactive store** (`store.svelte.ts`): `ShelfStore` runes class over the pure logic + storage. Async hydration via `hydrate()` with `loading`/`ready` state (not the constructor); `useStorage(storage, { carryOver })` swaps the backend at runtime. **Anonymous-local → signed-in-remote upgrade model:** unauthenticated users keep the local shelf; on sign-in the layout's `$effect` (`+layout.svelte`, see UI & routing) swaps to `PocketBaseShelfStorage` and `carryOver` merges the local shelf into the remote one via the pure `mergeShelves` (`sync.ts`, deduped by album id, earliest `addedAt` wins). Sign-in is an upgrade to sync, not a gate.
- **Testing:** the `.svelte.ts` runes classes (`store`, `session`) are thin and exercised via `pnpm check`/`build`; all real logic lives in pure modules with unit tests (`storage`/`sync`/`pocketbase`/`pbClient` `.test.ts`) that stub the injected client — never depend on a live PocketBase.

## Preferences (local-only) — `src/lib/prefs/`

A new layer mirroring the shelf's swappable/pure pattern, deliberately **decoupled** from the deep-link layer (it stores a plain platform-id string, never imports a plugin/resolver):

- **Pure logic** (`prefs.ts`): `Preferences` (today just `preferredPlatform`), `sanitizePreferences` guard, and `orderByPreferred(items, preferred)` — the stable, preferred-first reorder the Shelf page feeds the resolver's “Open in…” links through. Unit-tested (`prefs.test.ts`); `null` ⇒ default plugin order.
- **Persistence seam** (`storage.ts`): async `PreferencesStorage` with `LocalStoragePreferencesStorage` + `MemoryPreferencesStorage`, `createPreferencesStorage()` by env — same shape as `shelf/storage.ts`. **Local-only: not synced to PocketBase** (out of scope; works fully in anonymous mode). Reactive wrapper is `store.svelte.ts` (`PreferencesStore`, async `hydrate()`).

## UI & routing

Three first-class sections, each a prerendered SvelteKit route, sharing one nav in `src/routes/+layout.svelte`:

- **`/` Shelf/Play** (`+page.svelte`, the centerpiece): cover-forward browse/sort/roll-dice (scroll-into-view on the pick) + the `DeepLinkResolver`-backed “Open in…” affordance, ordered by the preferred-platform preference.
- **`/search`** (`search/+page.svelte`): debounced live search via `HttpAlbumProvider` (loading/empty/error, add-to-shelf, on-shelf indicator).
- **`/settings`** (`settings/+page.svelte`): the auth/account area (moved verbatim from the old single page) + the preferred-streaming-service picker.

The long-lived stores (`provider`/`shelf`/`session`/`prefs`/`deepLinks`) are created **once** in the layout and shared via `src/lib/appContext.ts` (`setAppContext`/`getAppContext`) so state survives navigation; the auth→storage swap `$effect` lives there too. **Design system:** shared tokens + base controls in `src/app.css` (warm “record shelf” palette, one amber accent, mono meta); the tactile album sleeve is `src/lib/components/Cover.svelte`, reused by Shelf and Search. Pages consume tokens — avoid per-component ad-hoc colors/spacing.

Tests stub `fetch` with fixtures from the report — never depend on live network.

## Maintaining this file

Keep this file for knowledge useful to almost every future agent session in this project.
Do not repeat what the codebase already shows; point to the authoritative file or command instead.
Prefer rewriting or pruning existing entries over appending new ones.
When updating this file, preserve this bar for all agents and keep entries concise.
