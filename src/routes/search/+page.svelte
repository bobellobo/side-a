<script lang="ts">
	import { onMount } from 'svelte';
	import { Cause, Effect, Exit, Option } from 'effect';
	import { getAppContext } from '$lib/appContext';
	import { albumRefToAlbum } from '$lib/albums';
	import type { AlbumRef } from '$lib/catalog/provider';
	import Cover from '$lib/components/Cover.svelte';

	const { provider, shelf } = getAppContext();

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
		const exit = await Effect.runPromiseExit(provider.searchAlbums(trimmed));
		if (seq !== searchSeq) return; // a newer search superseded this one
		if (Exit.isSuccess(exit)) {
			results = exit.value;
			status = 'loaded';
		} else {
			errorMessage = Option.getOrElse(Cause.failureOption(exit.cause), () => ({
				message: 'Search failed'
			})).message;
			status = 'error';
		}
	}

	function onInput() {
		clearTimeout(debounce);
		const q = query;
		debounce = setTimeout(() => runSearch(q), SEARCH_DEBOUNCE_MS);
	}

	onMount(() => () => clearTimeout(debounce));
</script>

<section class="search">
	<header class="search__head">
		<h1>Find an album</h1>
		<p class="note">Search the catalog, then add records to your shelf.</p>
		<div class="search__field">
			<span class="search__icon" aria-hidden="true">⌕</span>
			<input
				class="field"
				type="search"
				placeholder="Album or artist…"
				bind:value={query}
				oninput={onInput}
				aria-label="Search albums"
			/>
		</div>
	</header>

	{#if status === 'loading'}
		<p class="note" role="status">Searching…</p>
	{:else if status === 'error'}
		<p class="note note--error" role="alert">Something went wrong. {errorMessage}</p>
	{:else if status === 'idle'}
		<p class="note">Start typing to search for an album.</p>
	{:else if results.length === 0}
		<p class="note">No albums found for “{query}”.</p>
	{:else}
		<div class="crate">
			{#each results as ref (ref.id)}
				{@const album = albumRefToAlbum(ref)}
				{@const onShelf = shelf.has(ref.id)}
				<article class="record">
					<Cover {album} />
					<div class="record__meta">
						<h3 class="record__title" title={album.title}>{album.title}</h3>
						<p class="record__artist" title={album.artist}>{album.artist}</p>
						<p class="mono record__year">{album.year}</p>
					</div>
					{#if onShelf}
						<span class="on-shelf" aria-label="Already on your shelf">✓ On shelf</span>
					{:else}
						<button class="btn btn--accent" onclick={() => shelf.add(ref)}>+ Add to shelf</button>
					{/if}
				</article>
			{/each}
		</div>
	{/if}
</section>

<style>
	.search {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
	}

	.search__head {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		max-width: 40rem;
	}

	.search__head h1 {
		font-size: clamp(1.8rem, 4vw, 2.6rem);
	}

	.search__field {
		position: relative;
		margin-top: var(--space-2);
	}

	.search__icon {
		position: absolute;
		left: 1rem;
		top: 50%;
		transform: translateY(-50%);
		font-size: 1.2rem;
		color: var(--ink-faint);
		pointer-events: none;
	}

	.search__field .field {
		width: 100%;
		padding: 0.9rem 1.1rem 0.9rem 2.6rem;
		font-size: 1.05rem;
		border-radius: var(--r-pill);
	}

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

	.on-shelf {
		align-self: flex-start;
		padding: 0.5rem 0.2rem;
		font-size: 0.85rem;
		font-weight: 550;
		color: var(--good);
	}
</style>
