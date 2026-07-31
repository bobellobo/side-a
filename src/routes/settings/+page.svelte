<script lang="ts">
	import { getAppContext } from '$lib/appContext';

	const { session, prefs, deepLinks } = getAppContext();

	// ---- Account (auth) --------------------------------------------------
	// Email/password is the guaranteed tier-1 sign-in path; the anonymous-local
	// ⇄ signed-in-synced upgrade model is unchanged (driven by the layout's
	// storage-swap effect).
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

	// ---- Preferences -----------------------------------------------------
	// The choices come straight from the wired deep-link platforms, so this list
	// stays correct if a plugin is added/removed. Selecting one reorders the
	// shelf's "Open in…" links (see orderByPreferred); "No preference" keeps the
	// default plugin order.
	const platforms = deepLinks.platforms;
</script>

<section class="settings">
	<h1>Settings</h1>

	<!-- Account ------------------------------------------------------------ -->
	<section class="card" aria-labelledby="account-h">
		<div class="card__head">
			<h2 id="account-h">Account</h2>
			<p class="note">Sign in to sync your shelf across devices. Without it, your shelf lives on this device.</p>
		</div>

		{#if session.available}
			{#if session.user}
				<div class="account">
					<div class="account__who">
						<span class="dot dot--good" aria-hidden="true"></span>
						<div>
							<p class="account__state">Synced</p>
							<p class="account__email" title={session.user.email}>{session.user.email}</p>
						</div>
					</div>
					<button class="btn btn--ghost" onclick={() => session.signOut()}>Sign out</button>
				</div>
			{:else}
				<form class="auth" onsubmit={submitAuth}>
					<div class="auth__row">
						<label class="auth__label" for="auth-email">Email</label>
						<input
							class="field"
							id="auth-email"
							type="email"
							name="email"
							autocomplete="email"
							placeholder="you@example.com"
							bind:value={authEmail}
							required
						/>
					</div>
					<div class="auth__row">
						<label class="auth__label" for="auth-password">Password</label>
						<input
							class="field"
							id="auth-password"
							type="password"
							name="password"
							autocomplete={authMode === 'signin' ? 'current-password' : 'new-password'}
							placeholder="••••••••"
							bind:value={authPassword}
							required
						/>
					</div>
					<div class="auth__actions">
						<button class="btn btn--accent" type="submit" disabled={session.busy}>
							{authMode === 'signin' ? 'Sign in' : 'Create account'}
						</button>
						<button
							class="btn btn--ghost"
							type="button"
							onclick={() => (authMode = authMode === 'signin' ? 'register' : 'signin')}
						>
							{authMode === 'signin' ? 'Create an account' : 'Have an account? Sign in'}
						</button>
					</div>
					{#if session.error}
						<p class="note note--error" role="alert">{session.error}</p>
					{/if}
				</form>
			{/if}
		{:else}
			<p class="note">
				<span class="dot" aria-hidden="true"></span>
				Sync isn’t configured for this deployment — your shelf is saved locally on this device.
			</p>
		{/if}
	</section>

	<!-- Preferences -------------------------------------------------------- -->
	<section class="card" aria-labelledby="prefs-h">
		<div class="card__head">
			<h2 id="prefs-h">Preferred streaming service</h2>
			<p class="note">
				When you open a record from your shelf, this service leads the “Open in…” options.
			</p>
		</div>

		<fieldset class="choices">
			<legend class="sr-only">Preferred streaming service</legend>

			<label class="choice" class:choice--on={prefs.preferredPlatform === null}>
				<input
					type="radio"
					name="preferred-platform"
					checked={prefs.preferredPlatform === null}
					onchange={() => prefs.setPreferredPlatform(null)}
				/>
				<span class="choice__label">No preference</span>
				<span class="mono">default order</span>
			</label>

			{#each platforms as p (p.platform)}
				<label class="choice" class:choice--on={prefs.preferredPlatform === p.platform}>
					<input
						type="radio"
						name="preferred-platform"
						checked={prefs.preferredPlatform === p.platform}
						onchange={() => prefs.setPreferredPlatform(p.platform)}
					/>
					<span class="choice__label">{p.label}</span>
					<span class="mono">leads “Open in…”</span>
				</label>
			{/each}
		</fieldset>
	</section>
</section>

<style>
	.settings {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
		max-width: 46rem;
	}

	.settings h1 {
		font-size: clamp(1.8rem, 4vw, 2.6rem);
	}

	.card {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		padding: var(--space-5);
		background: var(--panel);
		border: 1px solid var(--line);
		border-radius: var(--r-lg);
		box-shadow: var(--shadow-sm);
	}

	.card__head {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.card__head h2 {
		font-size: 1.25rem;
	}

	/* Account */
	.account {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
	}

	.account__who {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.account__state {
		margin: 0;
		font-weight: 600;
	}

	.account__email {
		margin: 0;
		font-size: 0.85rem;
		color: var(--ink-soft);
		max-width: 22rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.dot {
		width: 0.6rem;
		height: 0.6rem;
		border-radius: 50%;
		background: var(--ink-faint);
		flex: none;
	}

	.dot--good {
		background: var(--good);
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--good) 30%, transparent);
	}

	.auth {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.auth__row {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	.auth__label {
		font-size: 0.8rem;
		color: var(--ink-soft);
	}

	.auth__actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-top: var(--space-1);
	}

	/* Preferences */
	.choices {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		border: none;
	}

	.choice {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: 0.75rem 1rem;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--r);
		cursor: pointer;
		transition:
			border-color 0.15s ease,
			background 0.15s ease;
	}

	.choice:hover {
		background: var(--surface-hover);
	}

	.choice--on {
		border-color: var(--accent);
		background: var(--accent-veil);
	}

	.choice input {
		accent-color: var(--accent);
		width: 1.05rem;
		height: 1.05rem;
	}

	.choice__label {
		font-weight: 550;
		flex: 1;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}
</style>
