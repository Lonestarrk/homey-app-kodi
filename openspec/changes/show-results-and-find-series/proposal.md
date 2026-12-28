# Proposal

## Why

Lists and suggestions are returned as action tokens, which only Advanced Flow can use, so a standard flow can play a suggestion but not tell the user what it is. Series can only be picked from a list when the flow is made, so they cannot be asked for by name.

## What Changes

- The suggestion card can show the movie on the TV: Kodi's information page when nothing is playing, otherwise a short notification.
- The favorites card can put its list in Homey's timeline, where a longer text fits.
- A flow action that plays the next episode of a series given as text, with the same tolerance for mistakes as movies.

## Capabilities

### New Capabilities
- `series-playback`: finding and playing series by name

### Modified Capabilities
- `movie-suggestions`: a suggestion can be shown on the TV
- `watch-history`: the list of favorites can be shown in Homey's timeline

## Impact

- Flow cards and the search code. Existing flows keep working and show nothing new unless the option is chosen.
