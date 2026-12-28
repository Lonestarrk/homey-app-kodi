# Design

## Context

See proposal.md for motivation. All cards share one cached movie list.

## Goals / Non-Goals

**Goals:**
- One place that knows about copies, so that every card behaves the same.

**Non-Goals:**
- Removing dead entries. Kodi does that itself with "Clean library".
- Telling a director's cut from the ordinary version. The highest resolution wins.
- Copies of episodes.

## Decisions

- **Copies are merged when the list is read**; the merged movie keeps the ids of its copies.
- **The highest play count is used, not the sum**, since tools that synchronize what is watched mark every copy.
- **Resolution and files are looked up only when a movie with copies is about to be played or shown.** Reading stream details for a whole library would be slow.
- **Resolution is compared by width**, because wide movies have a low height. If Kodi does not know it, the file name is used.
- **`Files.GetFileDetails` with `media: files` tells whether a file exists.** Tried on Kodi 20.5: for a missing file it either fails with "Invalid params" or gives an empty name and the size 0, while `media: video` answers as if it existed.
- **If no copy seems to exist, the best one is played anyway**, so that Kodi can show its own error, and a sleeping server is not mistaken for missing files.

## Risks / Trade-offs

- [Kodi only answers for files within its sources, so an existing copy outside them is skipped] → Another copy is played; library files are normally within the sources.
