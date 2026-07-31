<!--
  Cover — the tactile album *sleeve*: cover art as the dominant element, a warm
  shelf-lip "ledge" it rests on, a grounding drop shadow, and a hover lift that
  reads like pulling a record out. Shared by both the Search and Shelf views so
  the cover treatment stays identical everywhere. `picked` marks the roll-the-
  dice selection with an accent ring.
-->
<script lang="ts">
	import type { Album } from '$lib/albums';

	let {
		album,
		picked = false,
		eager = false
	}: { album: Album; picked?: boolean; eager?: boolean } = $props();
</script>

<div class="sleeve" class:sleeve--picked={picked}>
	<img
		class="sleeve__art"
		src={album.cover}
		alt="{album.title} by {album.artist} — album cover"
		loading={eager ? 'eager' : 'lazy'}
		draggable="false"
	/>
	<span class="sleeve__ledge" aria-hidden="true"></span>
</div>

<style>
	.sleeve {
		position: relative;
		border-radius: var(--r-sm);
		transition:
			transform 0.18s ease,
			filter 0.18s ease;
	}

	.sleeve__art {
		display: block;
		width: 100%;
		aspect-ratio: 1 / 1;
		object-fit: cover;
		border-radius: var(--r-sm);
		background: var(--surface);
		/* Sleeve edge: soft top-left highlight + grounding drop shadow. */
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, 0.06),
			inset 0 0 0 1px rgba(0, 0, 0, 0.35),
			var(--shadow);
	}

	/* The shelf lip the sleeve sits on. */
	.sleeve__ledge {
		position: absolute;
		left: 4%;
		right: 4%;
		bottom: -5px;
		height: 6px;
		border-radius: 0 0 var(--r-sm) var(--r-sm);
		background: var(--ledge);
		filter: blur(0.3px);
		opacity: 0.75;
		transition: opacity 0.18s ease;
	}

	.sleeve:hover {
		transform: translateY(-6px);
	}

	.sleeve:hover .sleeve__ledge {
		opacity: 1;
	}

	.sleeve--picked {
		transform: translateY(-6px);
	}

	.sleeve--picked .sleeve__art {
		box-shadow:
			inset 0 0 0 1px rgba(0, 0, 0, 0.35),
			0 0 0 3px var(--accent),
			var(--shadow-lg);
	}

	@media (prefers-reduced-motion: reduce) {
		.sleeve,
		.sleeve__ledge {
			transition: none;
		}
		.sleeve:hover,
		.sleeve--picked {
			transform: none;
		}
	}
</style>
