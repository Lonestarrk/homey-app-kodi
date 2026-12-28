# Design

## Context

See proposal.md for motivation. The movie list, with play counts, is already read from Kodi and kept for five minutes.

## Goals / Non-Goals

**Goals:**
- Reuse the movie list that the other cards read.

**Non-Goals:**
- Kodi's own "Favourites" menu, which holds shortcuts and has no play counts.
- Viewings outside Kodi, or before the library was created.

## Decisions

- **Favorite means most watched.** The user's own star rating was considered, but few libraries have it, and the owner asked for the number of viewings.
- **The list is reloaded every time**, because counts that are minutes old would be wrong right after a movie.
- **The list is always the top 20**, as the owner asked for, so the card has no settings.
- **The count is written in the list text** in Homey's language, so the text can be read aloud as it is. A second token has only the titles.

## Risks / Trade-offs

- [The list is an action token, so only Advanced Flow can use it] → The change `show-results-and-find-series` proposes a way for standard flows.
- [Kodi only counts a movie that is played nearly to the end] → Nothing to do in the app.
- [Only tested against a fake Kodi] → The owner tests on real devices.
