<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { HttpAlbumProvider } from '$lib/catalog/httpProvider';
	import type { AlbumRef } from '$lib/catalog/provider';
	import { albumRefToAlbum } from '$lib/albums';
	import { ShelfStore } from '$lib/shelf/store.svelte';
	import { SORT_ORDERS } from '$lib/shelf/shelf';
	import { SessionStore } from '$lib/shelf/session.svelte';
	import { PocketBaseShelfStorage } from '$lib/shelf/pocketbase';
	import { createShelfStorage } from '$lib/shelf/storage';
	import { DeepLinkResolver, type DeepLink } from '$lib/deeplinks/resolver';

	const provider = new HttpAlbumProvider();
	const shelf = new ShelfStore();
	const session = new SessionStore();
	const deepLinks = new DeepLinkResolver();

	// Persistence backend follows auth: anonymous users keep the local shelf;
	// signing in upgrades to the synced PocketBase backend (carrying the local
	// shelf across so nothing is lost), and signing out drops back to local.
	// The effect also performs the first async hydration on mount.
	$effect(() => {
		const user = session.user; // the only dependency: react to auth changes
		// Untrack the swap so reading the store's items inside useStorage() doesn't
		// make this effect re-run on every add/remove.
		untrack(() => {
			const client = session.shelfClient;
			if (user && client) {
				void shelf.useStorage(new PocketBaseShelfStorage(client), { carryOver: true });
			} else {
				void shelf.useStorage(createShelfStorage());
			}
		});
	});

	// Auth form state (email/password is the guaranteed tier-1 sign-in path).
	let authEmail = $state('');
	let authPassword = $state('');
	let authMode = $state<'signin' | 'register'>('signin');

	async function submitAuth(event: SubmitEvent) {
		event.preventDefault();
		const ok =
			authMode === 'signin'
				? await session.signIn(authEmail, authPassword)
				: await session.register(authEmail, authPassword);
		if (ok) authPassword = '';
	}

	const SEARCH_DEBOUNCE_MS = 350;

	let query = $state('');
	let results = $state<AlbumRef[]>([]);
	let status = $state<'idle' | 'loading' | 'loaded' | 'error'>('idle');
	let errorMessage = $state('');

	let debounce: ReturnType<typeof setTimeout> | undefined;
	// Guards against out-of-order responses clobbering newer ones.
	let searchSeq = 0;

	async function runSearch(q: string) {
		const trimmed = q.trim();
		const seq = ++searchSeq;
		if (trimmed === '') {
			results = [];
			status = 'idle';
			return;
		}
		status = 'loading';
		try {
			const found = await provider.searchAlbums(trimmed);
			if (seq !== searchSeq) return; // a newer search superseded this one
			results = found;
			status = 'loaded';
		} catch (err) {
			if (seq !== searchSeq) return;
			errorMessage = err instanceof Error ? err.message : 'Search failed';
			status = 'error';
		}
	}

	function onInput() {
		clearTimeout(debounce);
		const q = query;
		debounce = setTimeout(() => runSearch(q), SEARCH_DEBOUNCE_MS);
	}

	onMount(() => () => clearTimeout(debounce));

	// The shelf item the user has selected to "open in" a streaming app.
	let selectedId = $state<string | null>(null);
	// Tier-1 search links are guaranteed and network-free; tier-2 exact links
	// (Apple Music today) upgrade in place when the best-effort lookup lands.
	let openLinks = $state<DeepLink[]>([]);
	let openSeq = 0;

	const PLATFORM_LABELS = Object.fromEntries(
		deepLinks.platforms.map((p) => [p.platform, p.label])
	);

	async function selectForOpen(album: { id: string; artist: string; title: string }) {
		if (selectedId === album.id) {
			// Toggle the panel closed on re-click.
			selectedId = null;
			openLinks = [];
			return;
		}
		const seq = ++openSeq;
		selectedId = album.id;
		const query = { artist: album.artist, title: album.title };
		// Show guaranteed tier-1 links immediately, no waiting on the network.
		openLinks = deepLinks.searchLinks(query);
		try {
			const exact = await deepLinks.exactLinks(query);
			if (seq !== openSeq) return; // a newer selection superseded this one
			// Prefer an exact link over the search link for the same platform.
			const exactPlatforms = new Set(exact.map((l) => l.platform));
			openLinks = [
				...exact,
				...deepLinks.searchLinks(query).filter((l) => !exactPlatforms.has(l.platform))
			];
		} catch {
			// Tier-1 links already shown; best-effort tier-2 simply doesn't upgrade.
		}
	}

	// The shelf, ordered by the currently selected sort control.
	const shelfView = $derived(shelf.sorted.map((entry) => albumRefToAlbum(entry.ref)));

	function rollDice() {
		const pick = shelf.rollDice();
		if (pick && typeof document !== 'undefined') {
			// Scroll the highlighted album into view for the "picked" moment.
			requestAnimationFrame(() => {
				document.getElementById(`shelf-${pick.ref.id}`)?.scrollIntoView({
					behavior: 'smooth',
					block: 'center'
				});
			});
		}
	}
</script>

<svelte:head>
	<title>Side A</title>
	<meta name="description" content="Intentional album listening for the streaming era." />
</svelte:head>

<header class="brand">
	<span class="logo">Side&nbsp;A</span>
	{#if session.available}
		<div class="account">
			{#if session.user}
				<span class="who" title={session.user.email}>Synced · {session.user.email}</span>
				<button class="action" onclick={() => session.signOut()}>Sign out</button>
			{:else}
				<form class="auth" onsubmit={submitAuth}>
					<input
						type="email"
						name="email"
						autocomplete="email"
						placeholder="you@example.com"
						bind:value={authEmail}
						aria-label="Email"
						required
					/>
					<input
						type="password"
						name="password"
						autocomplete={authMode === 'signin' ? 'current-password' : 'new-password'}
						placeholder="Password"
						bind:value={authPassword}
						aria-label="Password"
						required
					/>
					<button class="action" type="submit" disabled={session.busy}>
						{authMode === 'signin' ? 'Sign in' : 'Create account'}
					</button>
					<button
						class="link"
						type="button"
						onclick={() => (authMode = authMode === 'signin' ? 'register' : 'signin')}
					>
						{authMode === 'signin' ? 'Create account' : 'Have an account? Sign in'}
					</button>
				</form>
			{/if}
			{#if session.error}
				<p class="note error auth-error" role="alert">{session.error}</p>
			{/if}
		</div>
	{/if}
</header>

<main>
	<div class="search">
		<input
			type="search"
			placeholder="Search albums..."
			bind:value={query}
			oninput={onInput}
			aria-label="Search albums"
		/>
	</div>

	<section class="panel" aria-label="Album search results">
		<h2 class="panel-title">Search</h2>
		{#if status === 'loading'}
			<p class="note" role="status">Searching…</p>
		{:else if status === 'error'}
			<p class="note error" role="alert">Something went wrong. {errorMessage}</p>
		{:else if status === 'idle'}
			<p class="note">Search for an album to add it to your shelf.</p>
		{:else if results.length === 0}
			<p class="note">No albums found for "{query}".</p>
		{:else}
			<div class="results">
				{#each results as ref (ref.id)}
					{@const album = albumRefToAlbum(ref)}
					{@const onShelf = shelf.has(ref.id)}
					<article class="album">
						<img src={album.cover} alt="{album.title} cover" loading="lazy" />
						<h3>{album.title}</h3>
						<p class="artist">{album.artist}</p>
						<p class="year">{album.year}</p>
						{#if onShelf}
							<span class="badge" aria-label="Already on your shelf">On shelf ✓</span>
						{:else}
							<button class="action" onclick={() => shelf.add(ref)}>Add to shelf</button>
						{/if}
					</article>
				{/each}
			</div>
		{/if}
	</section>

	<section class="panel" aria-label="Your shelf">
		<div class="shelf-head">
			<h2 class="panel-title">Your shelf <span class="count">({shelf.size})</span></h2>
			{#if session.user && shelf.syncError}
				<p class="note error sync-error" role="alert" title={shelf.syncError}>⚠ Not synced</p>
			{/if}
			{#if shelf.size > 0}
				<div class="controls">
					<label class="sort">
						Sort
						<select bind:value={shelf.sortOrder} aria-label="Sort shelf">
							{#each SORT_ORDERS as opt (opt.value)}
								<option value={opt.value}>{opt.label}</option>
							{/each}
						</select>
					</label>
					<button class="action dice" onclick={rollDice}>🎲 Roll the dice</button>
				</div>
			{/if}
		</div>

		{#if shelf.loading && !shelf.ready}
			<p class="note" role="status">Loading your shelf…</p>
		{:else if shelf.size === 0}
			<p class="note">
				Your shelf is empty. Add albums from search to start your collection.
				{#if session.available && !session.user}
					<br />Sign in to sync it across your devices.
				{/if}
			</p>
		{:else}
			<div class="results">
				{#each shelfView as album (album.id)}
					<article
						class="album"
						id="shelf-{album.id}"
						class:picked={shelf.pickedId === album.id}
					>
						<img src={album.cover} alt="{album.title} cover" loading="lazy" />
						<h3>{album.title}</h3>
						<p class="artist">{album.artist}</p>
						<p class="year">{album.year}</p>
						<div class="row">
							<button
								class="action"
								aria-expanded={selectedId === album.id}
								onclick={() => selectForOpen(album)}
							>
								{selectedId === album.id ? 'Close' : '▶ Open in…'}
							</button>
							<button class="action remove" onclick={() => shelf.remove(album.id)}>Remove</button>
						</div>
						{#if selectedId === album.id}
							<div class="open-links" aria-label="Open {album.title} in a streaming app">
								{#each openLinks as link (link.platform)}
									<a
										class="open-link"
										href={link.url}
										target="_blank"
										rel="noopener noreferrer"
									>
										{PLATFORM_LABELS[link.platform] ?? link.platform}
										{#if link.kind === 'exact'}<span class="exact" title="Exact album link">✓</span>{/if}
									</a>
								{/each}
							</div>
						{/if}
					</article>
				{/each}
			</div>
		{/if}
	</section>
</main>

<style>
	.brand {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 2rem 1.5rem 1rem;
		max-width: 64rem;
		margin: 0 auto;
		box-sizing: border-box;
	}

	.logo {
		font-size: 1.75rem;
		font-weight: 700;
		letter-spacing: 0.02em;
	}

	.account {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}

	.who {
		font-size: 0.8rem;
		color: #86efac;
		max-width: 16rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.auth {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
	}

	.auth input {
		padding: 0.4rem 0.6rem;
		font-size: 0.8rem;
		border-radius: 0.5rem;
		border: 1px solid #333;
		background: #18181b;
		color: inherit;
		min-width: 9rem;
	}

	.link {
		background: none;
		border: none;
		color: #a1a1aa;
		font-size: 0.75rem;
		text-decoration: underline;
		cursor: pointer;
		padding: 0.25rem;
	}

	.auth-error {
		flex-basis: 100%;
		margin: 0;
		font-size: 0.75rem;
		text-align: right;
	}

	main {
		flex: 1;
		width: 100%;
		max-width: 64rem;
		margin: 0 auto;
		padding: 0 1.5rem 3rem;
		box-sizing: border-box;
	}

	.search {
		display: flex;
		justify-content: center;
		margin-bottom: 2.5rem;
	}

	.search input {
		width: 100%;
		max-width: 32rem;
		padding: 0.75rem 1rem;
		font-size: 1rem;
		border-radius: 999px;
		border: 1px solid #333;
		background: #18181b;
		color: inherit;
	}

	.search input:focus {
		outline: 2px solid #6366f1;
		outline-offset: 2px;
	}

	.panel {
		margin-bottom: 3rem;
	}

	.panel-title {
		font-size: 1.1rem;
		font-weight: 600;
		margin: 0 0 1rem;
	}

	.count {
		color: #71717a;
		font-weight: 400;
	}

	.shelf-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		margin-bottom: 1rem;
	}

	.shelf-head .panel-title {
		margin: 0;
	}

	.controls {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}

	.sort {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		font-size: 0.85rem;
		color: #a1a1aa;
	}

	.sort select {
		padding: 0.4rem 0.6rem;
		border-radius: 0.5rem;
		border: 1px solid #333;
		background: #18181b;
		color: inherit;
		font-size: 0.85rem;
	}

	.results {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
		gap: 1.5rem;
	}

	.album {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		border-radius: 0.6rem;
		transition: box-shadow 0.2s ease;
	}

	.album.picked {
		outline: 2px solid #6366f1;
		outline-offset: 6px;
	}

	.album img {
		width: 100%;
		aspect-ratio: 1 / 1;
		object-fit: cover;
		border-radius: 0.5rem;
		background: #18181b;
	}

	.album h3 {
		font-size: 0.95rem;
		font-weight: 600;
		margin: 0.25rem 0 0;
	}

	.artist {
		font-size: 0.85rem;
		color: #a1a1aa;
		margin: 0;
	}

	.year {
		font-size: 0.75rem;
		color: #71717a;
		margin: 0 0 0.25rem;
	}

	.action {
		align-self: flex-start;
		padding: 0.35rem 0.7rem;
		font-size: 0.8rem;
		border-radius: 999px;
		border: 1px solid #333;
		background: #18181b;
		color: inherit;
		cursor: pointer;
	}

	.action:hover {
		border-color: #6366f1;
	}

	.action.dice {
		align-self: auto;
	}

	.action.remove {
		color: #a1a1aa;
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 0.25rem;
	}

	.open-links {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin-top: 0.5rem;
	}

	.open-link {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		padding: 0.3rem 0.6rem;
		font-size: 0.75rem;
		border-radius: 999px;
		border: 1px solid #333;
		background: #18181b;
		color: inherit;
		text-decoration: none;
	}

	.open-link:hover {
		border-color: #6366f1;
	}

	.open-link .exact {
		color: #86efac;
	}

	.badge {
		align-self: flex-start;
		padding: 0.35rem 0.7rem;
		font-size: 0.8rem;
		color: #86efac;
	}

	.note {
		color: #71717a;
	}

	.note.error {
		color: #fca5a5;
	}

	.sync-error {
		margin: 0;
		font-size: 0.8rem;
	}
</style>
