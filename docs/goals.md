# Goals & Non-Goals

> A living base. These goals define what side-a is committing to build and, just as
> importantly, what it is refusing to build. See [vision.md](./vision.md) for the why and
> [roadmap.md](./roadmap.md) for the sequencing.

## Goals

1. **Album-first curation.** Users search for albums and curate a personal library of pure
   album references. The album is the only first-class unit — no loose tracks, no
   algorithmic playlists.
2. **Browse, sort, and random pick.** Users can browse their shelf, sort it, and "roll the
   dice" for a random album when they can't decide.
3. **Native deep-link remote.** Playback happens by opening the selected album in the user's
   own native streaming app (Spotify, Apple Music, YouTube) via universal deep links. side-a
   is a remote control, not a player.
4. **Cross-device sync.** One shelf, synced across laptop and phone, backed by persistence
   and an auth system.
5. **Simple core.** Keep the core small and focused: album search and browse first, then the
   streaming interface. Guard against scope creep.
6. **Swappable providers (loose coupling).** Both external dependencies are pluggable:
   - The **album-metadata API** sits behind a swappable interface so the provider can change
     without rewriting the app.
   - The **streaming deep-link layer** is pluggable per platform, so adding or changing a
     target (Spotify, Apple Music, YouTube) is isolated to that plugin.
7. **Mobile-ready.** Architected to become a mobile app via Capacitor, sharing one shelf
   between web and mobile.

## Non-Goals

- **Not a player.** side-a will not stream, host, or play audio, and will not embed web
  players or handle DRM. Playback is delegated to native streaming apps.
- **Not track- or playlist-centric.** No saving individual tracks, no building playlists, no
  algorithmic recommendation feeds. That is the clutter side-a exists to escape.
- **Not a social network.** No feeds, follows, comments, or sharing mechanics in the core.
- **Not locked to one metadata provider.** We will not hard-code a single album-metadata API
  to the app; the choice stays behind a swappable interface (see [roadmap.md](./roadmap.md)
  for the current provider).
- **Not locked to one streaming platform.** No streaming target is privileged in the
  architecture; each is a deep-link plugin.

## Success Criteria

- A user can search for an album and add it to their shelf as an album reference.
- A user can browse, sort, and roll-the-dice on their shelf.
- Selecting an album opens it in the user's native streaming app via a deep link, on both
  laptop and phone.
- The same shelf appears, synced, after signing in on a different device.
- The metadata provider can be swapped by implementing the provider interface, with no
  changes to browse/curation code.
- A new streaming platform can be supported by adding a deep-link plugin, without touching
  the rest of the app.
- The codebase is packaged so a Capacitor mobile build is a natural next step, not a rewrite.
