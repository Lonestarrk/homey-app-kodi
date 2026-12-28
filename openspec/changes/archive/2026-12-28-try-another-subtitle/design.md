# Design

## Context

See proposal.md for motivation. The search window lists results with a language and a release name.

## Goals / Non-Goals

**Non-Goals:**
- Detecting by itself that a subtitle is out of sync, and shifting its timing.

## Decisions

- **Tried results are remembered by release name, and which of that name it is**, because services give no id that can be read. Only for the movie that is playing, and only until the app restarts.
- **A failed download is recognized by Kodi's error message on the screen.** A new subtitle replaces the file of the earlier one, so the number of subtitles in the player does not change.

## Risks / Trade-offs

- [After a restart of the app the first result is tried again] → Running the action once more goes on to the next.
