# Design

## Context

See proposal.md for motivation. The suggestion card already opens such pages.

## Goals / Non-Goals

**Non-Goals:**
- Pages of series and episodes.

## Decisions

- **The title is found in the same way as when a movie is played**, so small mistakes are fine and nothing is guessed.
- **The action fails while something is playing**, because the page would cover the video.

## Risks / Trade-offs

- [An open dialog in Kodi blocks the page] → The action fails and says so.
- [The card is only tested against a fake Kodi] → It opens the page with the same code as the suggestion card, which has been tried on a real one.
