# Design

## Context

See proposal.md for motivation. Kodi lists the subtitles of what is playing with language and flags.

## Goals / Non-Goals

**Non-Goals:**
- Recognizing subtitles whose language is not marked in the file.

## Decisions

- **One card for both**, since the owner wants Swedish text and does not care where it comes from.

## Risks / Trade-offs

- [An existing subtitle with bad timing is chosen every time] → Another one can be chosen in Kodi's menu.
