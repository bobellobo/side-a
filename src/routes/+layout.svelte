<script lang="ts">
	import '@fontsource/fira-mono';
	import '../app.css';
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { HttpAlbumProvider } from '$lib/catalog/httpProvider';
	import { ShelfStore } from '$lib/shelf/store.svelte';
	import { SessionStore } from '$lib/shelf/session.svelte';
	import { PocketBaseShelfStorage } from '$lib/shelf/pocketbase';
	import { createShelfStorage } from '$lib/shelf/storage';
	import { PreferencesStore } from '$lib/prefs/store.svelte';
	import { DeepLinkResolver } from '$lib/deeplinks/resolver';
	import { setAppContext } from '$lib/appContext';

	let { children } = $props();

	// The long-lived stores/services. Created once here (the layout persists
	// across client-side navigation) and shared with every section via context,
	// so the hydrated shelf, auth session and preferences survive navigation.
	const provider = new HttpAlbumProvider();
	const shelf = new ShelfStore();
	const session = new SessionStore();
	const prefs = new PreferencesStore();
	const deepLinks = new DeepLinkResolver();

	setAppContext({ provider, shelf, session, prefs, deepLinks });

	// Persistence backend follows auth: anonymous users keep the local shelf;
	// signing in upgrades to the synced PocketBase backend (carrying the local
	// shelf across so nothing is lost), and signing out drops back to local.
	// This effect also performs the shelf's first async hydration on mount.
	$effect(() => {
		const user = session.user; // the only dependency: react to auth changes
		untrack(() => {
			const client = session.shelfClient;
			if (user && client) {
				void shelf.useStorage(new PocketBaseShelfStorage(client), { carryOver: true });
			} else {
				void shelf.useStorage(createShelfStorage());
			}
		});
	});

	// Preferences hydrate once on mount (local-only, no auth coupling).
	onMount(() => {
		void prefs.hydrate();
	});

	const NAV = [
		{ href: '/', label: 'Shelf' },
		{ href: '/search', label: 'Search' },
		{ href: '/settings', label: 'Settings' }
	];

	const path = $derived(page.url.pathname);
</script>

<svelte:head>
	<title>Side A — your digital record shelf</title>
	<meta name="description" content="Intentional album listening for the streaming era." />
</svelte:head>

<div class="app">
	<header class="topbar">
		<a class="brand" href="/" aria-label="Side A — home">
			<span class="brand__mark" aria-hidden="true"></span>
			<span class="brand__word">Side&nbsp;A</span>
		</a>
		<nav class="nav" aria-label="Primary">
			{#each NAV as item (item.href)}
				<a
					class="nav__link"
					href={item.href}
					aria-current={path === item.href ? 'page' : undefined}
					class:active={path === item.href}
				>
					{item.label}
				</a>
			{/each}
		</nav>
	</header>

	<main class="content">
		{@render children()}
	</main>

	<footer class="footer">
		<span class="mono">side a · the album, front to back</span>
	</footer>
</div>

<style>
	.app {
		display: flex;
		flex-direction: column;
		min-height: 100vh;
	}

	.topbar {
		position: sticky;
		top: 0;
		z-index: 20;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
		padding: var(--space-3) var(--space-5);
		background: color-mix(in srgb, var(--bg) 86%, transparent);
		backdrop-filter: blur(12px);
		border-bottom: 1px solid var(--line);
	}

	.brand {
		display: inline-flex;
		align-items: center;
		gap: var(--space-3);
		text-decoration: none;
		color: var(--ink);
	}

	.brand__mark {
		width: 1.6rem;
		height: 1.6rem;
		border-radius: 50%;
		background:
			radial-gradient(circle at 50% 50%, #0c0a08 0 18%, transparent 19%),
			radial-gradient(circle at 50% 50%, var(--accent) 0 30%, #1a1712 31% 44%, var(--accent-strong) 45% 47%, #1a1712 48%);
		box-shadow: var(--shadow-sm);
		flex: none;
	}

	.brand__word {
		font-family: var(--font-display);
		font-size: 1.35rem;
		font-weight: 600;
		letter-spacing: 0.04em;
	}

	.nav {
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}

	.nav__link {
		padding: 0.4rem 0.85rem;
		border-radius: var(--r-pill);
		font-size: 0.9rem;
		font-weight: 550;
		color: var(--ink-soft);
		text-decoration: none;
		transition:
			color 0.15s ease,
			background 0.15s ease;
	}

	.nav__link:hover {
		color: var(--ink);
		background: var(--surface);
	}

	.nav__link.active {
		color: var(--accent-ink);
		background: var(--accent);
	}

	.content {
		flex: 1;
		width: 100%;
		max-width: var(--measure);
		margin: 0 auto;
		padding: var(--space-6) var(--space-5) var(--space-8);
	}

	.footer {
		padding: var(--space-5);
		text-align: center;
		border-top: 1px solid var(--line);
	}

	@media (max-width: 32rem) {
		.topbar {
			padding: var(--space-3) var(--space-4);
		}
		.content {
			padding: var(--space-5) var(--space-4) var(--space-6);
		}
		.brand__word {
			font-size: 1.15rem;
		}
	}
</style>
