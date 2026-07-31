<script lang="ts">
	import { getAppContext } from '$lib/appContext';
	import { albumRefToAlbum } from '$lib/albums';
	import { SORT_ORDERS } from '$lib/shelf/shelf';
	import { orderByPreferred } from '$lib/prefs/prefs';
	import { type DeepLink } from '$lib/deeplinks/resolver';
	import Cover from '$lib/components/Cover.svelte';

	const { shelf, session, prefs, deepLinks } = getAppContext();

	const PLATFORM_LABELS: Record<string, string> = Object.fromEntries(
		deepLinks.platforms.map((p) => [p.platform, p.label])
	);

	// The shelf, ordered by the currently selected sort control.
	const shelfView = $derived(shelf.sorted.map((entry) => albumRefToAlbum(entry.ref)));

	// ---- "Open in…" deep links -------------------------------------------
	// The shelf item selected for streaming, its raw resolved links (tier-1
	// immediately, tier-2 exact upgrading in place), and the display order —
	// derived so the preferred-platform preference reorders links live.
	let selectedId = $state<string | null>(null);
	let openLinks = $state<DeepLink[]>([]);
	let openSeq = 0;

	const displayLinks = $derived(orderByPreferred(openLinks, prefs.preferredPlatform));

	async function selectForOpen(album: { id: string; artist: string; title: string }) {
		if (selectedId === album.id) {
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

<section class="shelf">
	<header class="shelf__head">
		<div class="shelf__title">
			<h1>Your shelf</h1>
			<span class="mono shelf__count">{shelf.size} {shelf.size === 1 ? 'record' : 'records'}</span>
			{#if session.user && shelf.syncError}
				<span class="note--error sync-flag" role="alert" title={shelf.syncError}>⚠ Not synced</span>
			{/if}
		</div>

		{#if shelf.size > 0}
			<div class="shelf__controls">
				<label class="sort">
					<span class="mono">Sort</span>
					<select class="field" bind:value={shelf.sortOrder} aria-label="Sort shelf">
						{#each SORT_ORDERS as opt (opt.value)}
							<option value={opt.value}>{opt.label}</option>
						{/each}
					</select>
				</label>
				<button class="btn btn--accent" onclick={rollDice}>🎲 Roll the dice</button>
			</div>
		{/if}
	</header>

	{#if shelf.loading && !shelf.ready}
		<p class="note" role="status">Pulling your records off the shelf…</p>
	{:else if shelf.size === 0}
		<div class="empty">
			<div class="empty__art" aria-hidden="true">
				<span></span><span></span><span></span>
			</div>
			<h2>Your shelf is empty</h2>
			<p class="note">Find an album and add it to start your collection.</p>
			<a class="btn btn--accent" href="/search">Search for albums</a>
			{#if session.available && !session.user}
				<p class="note note--hint">Sign in from Settings to sync your shelf across devices.</p>
			{/if}
		</div>
	{:else}
		<div class="crate">
			{#each shelfView as album (album.id)}
				{@const isOpen = selectedId === album.id}
				<article class="record" id="shelf-{album.id}" class:record--open={isOpen}>
					<Cover {album} picked={shelf.pickedId === album.id} />

					<div class="record__meta">
						<h3 class="record__title" title={album.title}>{album.title}</h3>
						<p class="record__artist" title={album.artist}>{album.artist}</p>
						<p class="mono record__year">{album.year}</p>
					</div>

					<div class="record__actions">
						<button
							class="btn btn--accent"
							aria-expanded={isOpen}
							onclick={() => selectForOpen(album)}
						>
							{isOpen ? 'Close' : '▶ Open in…'}
						</button>
						<button
							class="btn btn--ghost"
							onclick={() => shelf.remove(album.id)}
							aria-label="Remove {album.title} from shelf"
						>
							Remove
						</button>
					</div>

					{#if isOpen}
						<div class="open" aria-label="Open {album.title} in a streaming app">
							{#each displayLinks as link, i (link.platform)}
								<a
									class="open__link"
									class:open__link--primary={i === 0}
									href={link.url}
									target="_blank"
									rel="noopener noreferrer"
								>
									{PLATFORM_LABELS[link.platform] ?? link.platform}
									{#if link.kind === 'exact'}<span
											class="open__exact"
											title="Exact album link">✓</span
										>{/if}
								</a>
							{/each}
						</div>
					{/if}
				</article>
			{/each}
		</div>
	{/if}
</section>

<style>
	.shelf {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
	}

	.shelf__head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--space-4);
	}

	.shelf__title {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	.shelf__title h1 {
		font-size: clamp(1.8rem, 4vw, 2.6rem);
	}

	.shelf__count {
		font-size: 0.8rem;
	}

	.sync-flag {
		font-size: 0.8rem;
	}

	.shelf__controls {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.sort {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}

	/* The crate: covers are the dominant element, generously sized. */
	.crate {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
		gap: var(--space-6) var(--space-5);
	}

	.record {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.record__meta {
		margin-top: var(--space-2);
		min-height: 3.4rem;
	}

	.record__title {
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.25;
		overflow: hidden;
		text-overflow: ellipsis;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
	}

	.record__artist {
		margin: 0.1rem 0 0;
		font-size: 0.88rem;
		color: var(--ink-soft);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.record__year {
		margin: 0.15rem 0 0;
	}

	.record__actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.open {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-top: var(--space-1);
		padding: var(--space-3);
		background: var(--panel);
		border: 1px solid var(--line);
		border-radius: var(--r);
	}

	.open__link {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		padding: 0.4rem 0.75rem;
		font-size: 0.8rem;
		font-weight: 550;
		border-radius: var(--r-pill);
		border: 1px solid var(--line-strong);
		background: var(--surface);
		text-decoration: none;
		color: var(--ink);
		transition:
			border-color 0.15s ease,
			background 0.15s ease;
	}

	.open__link:hover {
		border-color: var(--accent);
		background: var(--surface-hover);
	}

	.open__link--primary {
		background: var(--accent);
		color: var(--accent-ink);
		border-color: transparent;
		font-weight: 650;
	}

	.open__link--primary:hover {
		background: var(--accent-strong);
	}

	.open__exact {
		color: var(--good);
	}

	.open__link--primary .open__exact {
		color: var(--accent-ink);
	}

	/* Empty state — a stylised trio of leaning sleeves. */
	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-3);
		text-align: center;
		padding: var(--space-8) var(--space-4);
	}

	.empty h2 {
		font-size: 1.5rem;
	}

	.empty .btn {
		margin-top: var(--space-2);
	}

	.note--hint {
		font-size: 0.85rem;
	}

	.empty__art {
		display: flex;
		align-items: flex-end;
		gap: 0.5rem;
		margin-bottom: var(--space-2);
	}

	.empty__art span {
		width: 3.2rem;
		height: 3.2rem;
		border-radius: var(--r-sm);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}

	.empty__art span:nth-child(1) {
		transform: rotate(-6deg) translateY(4px);
	}

	.empty__art span:nth-child(3) {
		transform: rotate(6deg) translateY(4px);
	}
</style>
