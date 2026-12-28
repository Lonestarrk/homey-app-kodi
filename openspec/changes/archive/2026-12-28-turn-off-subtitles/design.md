# Design

## Context

See proposal.md for motivation.

## Goals / Non-Goals

**Non-Goals:**
- Changing the size or look of subtitles.

## Decisions

- **`Player.SetSubtitle` with `off`** is used, which hides the subtitle and keeps it in the list.

## Risks / Trade-offs

- [Kodi remembers the choice for the movie] → The card for Swedish subtitles turns them on again.
