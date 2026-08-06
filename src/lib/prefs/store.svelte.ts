/**
 * Reactive preferences store — the thin Svelte-runes layer over the pure
 * preferences logic (`./prefs`) and the persistence seam (`./storage`).
 *
 * Mirrors `../shelf/store.svelte.ts`: async hydration (call `hydrate()` after
 * construction and read `ready` to avoid writing a default over a not-yet-loaded
 * value), every mutation written straight back through `PreferencesStorage`.
 * Preferences are local-only today, so there is no backend-swap machinery — but
 * the seam is async so one could be added without changing callers.
 *
 * The public API still takes/returns plain `PreferencesStorage`/`Promise`s —
 * Effect only appears internally, where `load()`/`save()` run as
 * `Effect.Effect`s through a `PreferencesStorageService` `Layer`
 * (`./service.ts`) built once from the injected storage.
 */
import { Effect, type Layer } from 'effect';
import {
	DEFAULT_PREFERENCES,
	type PreferredPlatform,
	type Preferences
} from './prefs';
import {
	createPreferencesStorage,
	type PreferencesStorage,
	type PreferencesStorageError
} from './storage';
import { PreferencesStorageService, layerFromStorage } from './service';

export class PreferencesStore {
	readonly #layer: Layer.Layer<PreferencesStorageService>;
	#prefs = $state<Preferences>({ ...DEFAULT_PREFERENCES });
	/** True until the persisted preferences have loaded at least once. */
	loading = $state(true);
	/** True once preferences have hydrated from storage. */
	ready = $state(false);

	constructor(storage: PreferencesStorage = createPreferencesStorage()) {
		this.#layer = layerFromStorage(storage);
	}

	/** Run a `PreferencesStorageService` effect against the backend Layer. */
	#run<A>(effect: Effect.Effect<A, PreferencesStorageError, PreferencesStorageService>): Promise<A> {
		return Effect.runPromise(Effect.provide(effect, this.#layer));
	}

	/** The preferred streaming platform id, or `null` for default ordering. */
	get preferredPlatform(): PreferredPlatform {
		return this.#prefs.preferredPlatform;
	}

	/** Load persisted preferences into memory. Safe to call more than once. */
	async hydrate(): Promise<void> {
		this.loading = true;
		try {
			this.#prefs = await this.#run(Effect.andThen(PreferencesStorageService, (s) => s.load()));
		} finally {
			this.loading = false;
			this.ready = true;
		}
	}

	/** Set (or clear, with `null`) the preferred platform and persist it. */
	setPreferredPlatform(platform: PreferredPlatform): void {
		this.#prefs = { ...this.#prefs, preferredPlatform: platform };
		// Persistence is best-effort and async; the in-memory update is what the
		// UI reacts to. A rejected save is swallowed (local-only, low stakes).
		void this.#run(Effect.andThen(PreferencesStorageService, (s) => s.save(this.#prefs)));
	}
}
