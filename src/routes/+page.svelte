<script lang="ts">
	import { mockAlbums, type Album } from '$lib/albums';

	let query = $state('');

	// Client-side filter over mocked data for now. Will be replaced by a
	// call to an open music catalog API (albums only) once wired up.
	let results: Album[] = $derived(
		query.trim() === ''
			? mockAlbums
			: mockAlbums.filter(
					(album) =>
						album.title.toLowerCase().includes(query.toLowerCase()) ||
						album.artist.toLowerCase().includes(query.toLowerCase())
				)
	);
</script>

<svelte:head>
	<title>Side A</title>
	<meta name="description" content="Intentional album listening for the streaming era." />
</svelte:head>

<header class="brand">
	<span class="logo">Side&nbsp;A</span>
</header>

<main>
	<div class="search">
		<input
			type="search"
			placeholder="Search albums..."
			bind:value={query}
			aria-label="Search albums"
		/>
	</div>

	<section class="results" aria-label="Album results">
		{#each results as album (album.id)}
			<article class="album">
				<img src={album.cover} alt="{album.title} cover" loading="lazy" />
				<h2>{album.title}</h2>
				<p class="artist">{album.artist}</p>
				<p class="year">{album.year}</p>
			</article>
		{:else}
			<p class="empty">No albums found.</p>
		{/each}
	</section>
</main>

<style>
	.brand {
		display: flex;
		justify-content: center;
		padding: 2rem 1rem 1rem;
	}

	.logo {
		font-size: 1.75rem;
		font-weight: 700;
		letter-spacing: 0.02em;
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
		margin-bottom: 2rem;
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

	.results {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
		gap: 1.5rem;
	}

	.album {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.album img {
		width: 100%;
		aspect-ratio: 1 / 1;
		object-fit: cover;
		border-radius: 0.5rem;
		background: #18181b;
	}

	.album h2 {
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
		margin: 0;
	}

	.empty {
		grid-column: 1 / -1;
		text-align: center;
		color: #71717a;
	}
</style>
