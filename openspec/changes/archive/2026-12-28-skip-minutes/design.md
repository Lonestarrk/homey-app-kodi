# Design

## Context

See proposal.md for motivation. Kodi reports the time and length of what is playing.

## Goals / Non-Goals

**Non-Goals:**
- Going to a certain time.

## Decisions

- **The app reads the position and seeks to an absolute time** with `Player.Seek`, instead of using Kodi's relative seek. The result at the start and the end is then the app's own choice, and not up to the Kodi version.
- **Skipping past the end fails**, because ending a movie by mistake is worse than an error.

## Risks / Trade-offs

- [Some streams cannot be skipped in] → Kodi's error is passed on.
