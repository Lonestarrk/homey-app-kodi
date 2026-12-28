# Proposal

## Why

The first run against the owner's library of about a thousand movies found two faults. Movies that are in the library more than once cannot be played by title, because the app takes the copies for different movies. A movie without a title becomes an empty line. Some copies are also only entries in the library, whose files have been moved.

## What Changes

- Copies of a movie count as one movie in lists, searches, favorites and suggestions.
- The copy with the highest resolution is played. Copies whose files are gone are skipped.
- A movie without a title is shown by its file name.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `movie-search`: copies count as one movie, the best copy is played, and every movie has a name
- `movie-suggestions`: a movie is watched if any copy of it is
- `watch-history`: a movie with several copies is listed once

## Impact

- How the movie list is read, and how a movie is started. Flows that point to a certain copy play the best copy instead.
