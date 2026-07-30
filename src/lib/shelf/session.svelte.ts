/**
 * Reactive auth session — the thin Svelte-runes layer over the real PocketBase
 * client (`./pbClient`). It exposes who is signed in plus email/password
 * sign-in / register / sign-out, and hands out a `ShelfPbClient` the store can
 * hydrate a `PocketBaseShelfStorage` from.
 *
 * Tier-1 auth is email/password: it has zero WebView friction and works
 * everywhere, so it ships first. OAuth (Google/Apple) is a deliberate tier-2
 * upgrade (see `signInWithOAuth`) — scaffolded here and safe to wire later
 * behind an in-app browser, mirroring the deep-link layer's tier-1/tier-2
 * split. Persisted auth is token-based (PocketBase `authStore`), which is what
 * keeps it Capacitor-ready.
 *
 * When no `PUBLIC_POCKETBASE_URL` is configured the client is `null`, `available`
 * is false, and the app stays in anonymous local-only mode.
 */
import type PocketBase from 'pocketbase';
import { createPocketBase, toShelfPbClient } from './pbClient';
import type { ShelfPbClient } from './pocketbase';

/** The default PocketBase auth collection the app authenticates against. */
export const USERS_COLLECTION = 'users';

/** The signed-in user, reduced to what the UI needs. */
export type SessionUser = { id: string; email: string };

function toSessionUser(pb: PocketBase): SessionUser | null {
	const record = pb.authStore.record;
	if (!record) return null;
	return { id: record.id, email: (record.email as string | undefined) ?? '' };
}

function messageFor(err: unknown): string {
	if (err && typeof err === 'object' && 'message' in err) {
		const message = (err as { message?: unknown }).message;
		if (typeof message === 'string' && message) return message;
	}
	return 'Something went wrong. Please try again.';
}

export class SessionStore {
	readonly #pb: PocketBase | null;
	/** The current signed-in user, or null when anonymous. */
	user = $state<SessionUser | null>(null);
	/** True while a sign-in/register request is in flight. */
	busy = $state(false);
	/** Last auth error message for the UI, cleared on the next attempt. */
	error = $state<string | null>(null);

	constructor(pb: PocketBase | null = createPocketBase()) {
		this.#pb = pb;
		if (pb) {
			this.user = toSessionUser(pb);
			// Keep reactive state in lockstep with token changes (incl. expiry).
			pb.authStore.onChange(() => {
				this.user = toSessionUser(pb);
			});
		}
	}

	/** Whether a remote PocketBase backend is configured at all. */
	get available(): boolean {
		return this.#pb !== null;
	}

	/** A `ShelfPbClient` for the store to back `PocketBaseShelfStorage` with. */
	get shelfClient(): ShelfPbClient | null {
		return this.#pb ? toShelfPbClient(this.#pb) : null;
	}

	async #run(action: (pb: PocketBase) => Promise<unknown>): Promise<boolean> {
		if (!this.#pb) {
			this.error = 'Sync is not configured for this deployment.';
			return false;
		}
		this.busy = true;
		this.error = null;
		try {
			await action(this.#pb);
			return true;
		} catch (err) {
			this.error = messageFor(err);
			return false;
		} finally {
			this.busy = false;
		}
	}

	/** Sign in with email + password. Returns true on success. */
	signIn(email: string, password: string): Promise<boolean> {
		return this.#run((pb) => pb.collection(USERS_COLLECTION).authWithPassword(email, password));
	}

	/** Create an account, then sign the new user in. Returns true on success. */
	register(email: string, password: string): Promise<boolean> {
		return this.#run(async (pb) => {
			await pb
				.collection(USERS_COLLECTION)
				.create({ email, password, passwordConfirm: password });
			await pb.collection(USERS_COLLECTION).authWithPassword(email, password);
		});
	}

	/**
	 * Tier-2 (optional): sign in via an OAuth2 provider configured on the
	 * PocketBase server (e.g. `google`, `apple`). Uses PocketBase's all-in-one
	 * flow, which opens a provider window; for Capacitor this must later be
	 * routed through an in-app browser + deep-link redirect. Left as a thin,
	 * best-effort scaffold — email/password is the guaranteed tier-1 path.
	 */
	signInWithOAuth(provider: string): Promise<boolean> {
		return this.#run((pb) => pb.collection(USERS_COLLECTION).authWithOAuth2({ provider }));
	}

	/** Sign out and drop the persisted token. */
	signOut(): void {
		this.#pb?.authStore.clear();
	}
}
