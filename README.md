# Side A

![SvelteKit 2](https://img.shields.io/badge/SvelteKit-2.x-ff3e00?logo=svelte)
![Svelte 5](https://img.shields.io/badge/Svelte-5.x-ff3e00?logo=svelte)
![TypeScript Strict](https://img.shields.io/badge/TypeScript-Strict-2563eb?logo=typescript)
![Vite](https://img.shields.io/badge/Vite-8.x-646cff?logo=vite)
![pnpm](https://img.shields.io/badge/pnpm-workspace-f69220?logo=pnpm)

Intentional album listening for the streaming era.

Side A is a **digital record shelf**: search, curate, and organize a library of pure
*album references* — not tracks or playlists — then browse, sort, or roll the dice for a
pick. To listen, Side A acts as a **remote control**, using universal deep links to open the
chosen album in your native streaming app (Spotify, Apple Music, YouTube).

This repo is a fresh rebuild on SvelteKit, currently bootstrapped from the SvelteKit demo
template as a starting point.

## Project docs

Start here to understand what Side A is and where it's going:

- [docs/vision.md](docs/vision.md) — the record-shelf vision and the streaming-era problem
  it solves; the album-first, deep-link-remote model.
- [docs/goals.md](docs/goals.md) — concrete goals, non-goals, and success criteria.
- [docs/roadmap.md](docs/roadmap.md) — the phased plan, from swappable album search through
  Capacitor mobile.
- [docs/deployment/pocketbase.md](docs/deployment/pocketbase.md) — operator runbook for the
  self-hosted PocketBase sync backend (Phase 4 durable persistence + cross-device auth).

## Stack

- SvelteKit 2 + Svelte 5
- TypeScript strict mode
- Vite 8
- pnpm workspace, engine-strict enabled

## Getting Started

### Prerequisites

- Node.js (see `.npmrc` / `engine-strict` for enforced version)
- pnpm

### 1) Install dependencies

```bash
pnpm install
```

### 2) Start the dev server

```bash
pnpm dev

# or start the server and open the app in a new browser tab
pnpm dev -- --open
```

### 3) Build for production

```bash
pnpm build
```

Preview the production build with `pnpm preview`.

### Optional: cross-device sync (Phase 4)

Sign-in and shelf sync are backed by a self-hosted **PocketBase** instance. Set
`PUBLIC_POCKETBASE_URL` (see [.env.example](.env.example)) to your HTTPS PocketBase origin to enable
it; leave it unset and the app runs in anonymous, local-only mode. Standing up the backend is a
one-time operator task — follow [docs/deployment/pocketbase.md](docs/deployment/pocketbase.md).

> To deploy, you may need to install an [adapter](https://svelte.dev/docs/kit/adapters) for your target environment.

## Scripts

- `pnpm dev`: Start the Vite dev server.
- `pnpm build`: Create a production build.
- `pnpm preview`: Preview the production build.
- `pnpm check`: Sync SvelteKit types and run `svelte-check`.
- `pnpm check:watch`: Same as `check`, in watch mode.
- `pnpm test`: Run unit tests (vitest) once.
- `pnpm test:watch`: Same as `test`, in watch mode.

## Roadmap

See [docs/roadmap.md](docs/roadmap.md) for the full phased plan.
