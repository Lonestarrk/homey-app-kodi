# Design

## Context

See proposal.md for motivation. The title search already works on any item with a title and year, and the app can already show notifications in Kodi.

## Goals / Non-Goals

**Goals:**
- Make suggestions, favorites and series usable from standard flows.

**Non-Goals:**
- Choosing a certain episode by text.

## Decisions

- **TV for the suggestion, timeline for the list.** A Kodi notification is one short line that disappears; a list does not fit there.
- **Options are off by default**, so existing flows behave as before.
- **Series reuse the movie title search**, with the same limits, instead of rules of their own.

## Risks / Trade-offs

- [Kodi cuts long notification texts] → Only title, year and rating are shown.
