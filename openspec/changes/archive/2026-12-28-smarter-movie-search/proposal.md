# Proposal

## Why

A movie can only be started if its title is given almost exactly, which fails when the title is spoken or half remembered. There is also no way to get a list of movies, or a tip about a good movie that has not been watched.

## What Changes

- A flow action that returns a list of movies matching a search.
- Titles that are slightly wrong still find the movie, in searches and when playing by title. An unclear title gives the alternatives instead of a guess.
- A movie that was just added to Kodi is found at once, and an empty library is reported as such.
- A flow action that suggests an unwatched movie by genre and lowest rating, on Rotten Tomatoes, IMDb, Metacritic, TMDB or the average, and one that plays the suggestion.
- Optional rating lookups at OMDb, for ratings Kodi does not have.
- A flow action that goes to the next or previous chapter.

## Capabilities

### New Capabilities
- `movie-search`: finding, listing and playing movies by a title or search text that may be inexact
- `movie-suggestions`: suggesting unwatched movies by genre and rating, and playing the suggestion
- `playback-control`: controlling what is playing in Kodi

### Modified Capabilities

None.

## Impact

- Flow cards, device settings and texts of the Kodi driver; the Kodi client and the search code.
- New optional external service: omdbapi.com, used only if the user adds their own key.
- Existing flows keep working.
