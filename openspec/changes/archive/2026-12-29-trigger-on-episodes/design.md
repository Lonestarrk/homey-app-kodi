# Design

## Context

See proposal.md for motivation. The app already knows whether a movie or an episode is playing.

## Goals / Non-Goals

**Non-Goals:**
- A trigger for an episode watched to the end.

## Decisions

- **Movies and episodes never run each other's trigger**, so flows for them cannot conflict.
- **The next episode counts as a start**, also when Kodi starts it by itself.

## Risks / Trade-offs

- [The start is noticed by polling] → It can take up to five seconds, as for movies.
