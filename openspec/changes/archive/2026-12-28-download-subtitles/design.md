# Design

## Context

See proposal.md for motivation. JSON-RPC has no method for downloading subtitles; only Kodi's window can do it.

## Goals / Non-Goals

**Non-Goals:**
- Other languages, choosing among results, and downloading automatically.

## Decisions

- **The app opens Kodi's window and selects the first result.** The subtitle service puts the best match first. Calling a service directly would need its own account handling.
- **The search language is set to Swedish during the search only**, so that the list holds nothing else. The language of the result is checked before it is selected.
- **The result is checked in the player**, because the window also closes when the download fails (seen on Kodi 20.5).
- **The card waits at most 8 seconds.** After that the work goes on by itself.

## Risks / Trade-offs

- [If the app is stopped in the middle of a search, the language setting stays Swedish] → The search takes seconds; the setting can be changed in Kodi.
- [A skin with another layout for the window] → The control ids are fixed by Kodi, so skins have to use them.
