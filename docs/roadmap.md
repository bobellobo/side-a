# Roadmap

> A phased, living plan — not a schedule. Phases are ordered by dependency: each builds on
> the one before it. See [vision.md](./vision.md) for the north star and
> [goals.md](./goals.md) for the goals and non-goals each phase serves.

The guiding sequence follows the captain's direction: **build the album foundation first,
then interface with streaming platforms.** Loose coupling is a constraint on every phase,
not a later cleanup step.

## Phase 1 — Album search & discography (swappable open API)

Build the foundation: search for albums and browse discographies, backed by an open
album-metadata API **behind a swappable provider interface**.

- Define the internal album-reference model the rest of the app depends on.
- Define the metadata-provider interface (search, lookup, discography) so the app never
  talks to a concrete API directly.
- Implement one provider against that interface.

> **Open decision — metadata provider.** Which open API backs Phase 1 is deliberately
> unresolved. Open APIs for album references are scarce (Apple Music and Spotify have
> restricted theirs), so we need one that is well-maintained, accessible, and high in data
> quality. A parallel investigation, **`sidea-api-a1`**, is producing the recommendation.
> The swappable interface exists precisely so this choice can land — or change — without
> disrupting later phases. Do not hard-pick a provider ahead of that decision.

## Phase 2 — Curation, browse, sort, random pick

Turn album references into a shelf.

- Add albums to a personal library; remove and organize them.
- Browse the shelf.
- Sort the shelf.
- "Roll the dice" for a random album.

At this phase the shelf can live in local/session storage; durable cross-device persistence
arrives in Phase 4.

## Phase 3 — Pluggable deep-link remote layer

Make side-a the remote control: open a selected album in the user's native streaming app via
universal deep links.

- Define a pluggable deep-link interface, one plugin per platform, with no strongly-coupled
  implementation.
- Targets are **Apple Music, Spotify, and YouTube** (the most common). **Implement the
  easiest platform first**, then work outward to the others.
- No embedded players, no DRM — deep links only.

## Phase 4 — Persistence & cross-device auth

Make one shelf follow the user everywhere.

- Add durable persistence for the shelf.
- Add an auth system so a signed-in user sees the same synced shelf on laptop and phone.

## Phase 5 — Capacitor mobile

Package side-a as a mobile app via [Capacitor](https://capacitorjs.com/), sharing one shelf
between web and mobile. The album model, provider interface, and deep-link plugins from the
earlier phases carry over unchanged; this phase should be packaging, not a rewrite.

## Cross-cutting: loose coupling

Two seams stay swappable across every phase:

- **Metadata provider** — the album-metadata API behind a single interface (Phase 1).
- **Deep-link targets** — one pluggable plugin per streaming platform (Phase 3).

Keeping these behind interfaces is what lets the `sidea-api-a1` provider decision land later,
lets new streaming platforms be added incrementally, and keeps the core simple.
