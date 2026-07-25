# Side A

![SvelteKit 2](https://img.shields.io/badge/SvelteKit-2.x-ff3e00?logo=svelte)
![Svelte 5](https://img.shields.io/badge/Svelte-5.x-ff3e00?logo=svelte)
![TypeScript Strict](https://img.shields.io/badge/TypeScript-Strict-2563eb?logo=typescript)
![Vite](https://img.shields.io/badge/Vite-8.x-646cff?logo=vite)
![pnpm](https://img.shields.io/badge/pnpm-workspace-f69220?logo=pnpm)

Intentional album listening for the streaming era.

Most streaming apps are optimized for tracks, playlists, and passive recommendation loops. Side A is a focused app for people who want to browse and choose full albums like they would from a physical shelf.

This repo is a fresh rebuild on SvelteKit, currently bootstrapped from the SvelteKit demo template as a starting point.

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

> To deploy, you may need to install an [adapter](https://svelte.dev/docs/kit/adapters) for your target environment.

## Scripts

- `pnpm dev`: Start the Vite dev server.
- `pnpm build`: Create a production build.
- `pnpm preview`: Preview the production build.
- `pnpm check`: Sync SvelteKit types and run `svelte-check`.
- `pnpm check:watch`: Same as `check`, in watch mode.

## Roadmap

- Replace the SvelteKit demo scaffolding with the actual Side A UI.
- Album browsing and selection flow.
- Persistence layer for saved albums/listening state.
