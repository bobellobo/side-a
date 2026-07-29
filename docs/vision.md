# Vision

> This is a living base, not a permanent spec. It captures the captain's founding
> vision so future workers share the same north star. Revise it deliberately, not casually.

## The problem: streaming lost the album

Streaming made every song instantly available and, in doing so, quietly dissolved the
album. Libraries fill up with individual tracks, algorithmic playlists, and temporary
saves. The default listening posture is passive: a machine queues the next track, and
attention drifts. The intentional act of choosing a record and sitting with it front to
back — the ritual of physical music — has no real home in a modern streaming app.

## The vision: a digital record shelf

**side-a brings back the intentionality of physical listening.** It recreates the feeling
of standing at a CD or vinyl shelf, running a finger along the spines, picking one album,
and listening to it whole.

side-a is a standalone **digital record shelf**. Users search for, curate, and organize a
personal library of **album references** — not tracks, not playlists. They browse their
collection, sort it, or "roll the dice" for a random pick when they can't decide. The unit
of everything in side-a is the album.

## Two ideas at the core

### 1. Album-first, always

The library holds pure album references. There are no loose tracks and no algorithmic
playlists. This constraint is the point: it restores the album as the unit of listening and
keeps the shelf uncluttered and intentional.

### 2. A remote control, not a player

side-a does not stream audio. When it is time to listen, the app acts as a **remote
control**: it uses universal **deep links** to open the chosen album directly in the user's
own native streaming app — Spotify, Apple Music, or YouTube. No embedded web players, no
DRM, no re-licensing. side-a decides *what* to listen to; the user's existing streaming
subscription handles *playing* it.

## Design principles

- **Core stays simple.** Build the album search and browse foundation first so we can
  create the discography, then focus on interfacing with streaming platforms. Resist scope
  creep in the core.
- **Loose coupling, everywhere.** The album-metadata API sits behind a swappable interface
  so we can change providers later without rewriting the app. The streaming deep-link layer
  is pluggable per platform (Spotify, Apple Music, YouTube), with no strongly-coupled
  implementation. See [goals.md](./goals.md) and [roadmap.md](./roadmap.md).
- **Cross-device by default.** The shelf must feel the same on a laptop and a phone, which
  means persistence and an auth system that syncs one shelf across every platform.
- **Built to become mobile.** side-a is intended to become a mobile app via
  [Capacitor](https://capacitorjs.com/); web and mobile share one shelf.

## Known constraint: the metadata API

Open APIs for browsing album references are scarce. Apple Music and Spotify have restricted
theirs, so we need a source that is well-maintained, accessible, and high in data quality.
**This choice is deliberately open** — a parallel investigation (task `sidea-api-a1`) is
producing a recommendation. These docs treat the metadata provider as a swappable decision,
not a committed one; see the roadmap for how the swappable interface protects that choice.

## What success feels like

A user opens side-a on any device, sees the shelf they curated, picks an album — by
browsing, sorting, or rolling the dice — taps play, and their native streaming app opens
straight to that album, ready to listen front to back.
