# Proposal

## Why

The owner asked for the cards that are obviously missing. Lights and similar flows need to know when a movie starts, is paused and ends. Watched marks can be wrong with no way to correct them from Homey, and new files need a visit to Kodi.

## What Changes

- Triggers for playback paused and resumed, a movie started, and a movie watched to the end.
- Actions that list what was added last, mark a movie as watched or unwatched, and update or clean the library.

## Capabilities

### New Capabilities
- `playback-triggers`: flows that start on what happens in Kodi
- `library-upkeep`: watched marks, updating and cleaning

### Modified Capabilities
- `library-listing`: what was added last

## Impact

- New flow cards only. Existing flows are not affected.
