# Design

## Context

See proposal.md for motivation. Kodi can fill its queue over JSON-RPC, but cannot save a playlist.

## Goals / Non-Goals

**Non-Goals:**
- Movies, or several series, in one playlist.
- Playlists as files in Kodi.

## Decisions

- **Episodes are given as text** ("1x10, 1x13-16, s2"), so an assistant can write the list.
- **Episodes are saved by number**, because Kodi gives them new ids when they are refreshed. Those not in the library are kept and reported.
- **The place is kept by the app**, not taken from what is watched, so it works for a series that has been seen before. Only the playlist started last is followed.
- **The app seeks to the resume point itself**, because Kodi ignores the resume option when it opens a queue.

## Risks / Trade-offs

- [Kodi is asked every 5 seconds] → An episode stopped within seconds of its start may not be noted.
- [Only tested against a fake Kodi] → To be tried on the Homey.
