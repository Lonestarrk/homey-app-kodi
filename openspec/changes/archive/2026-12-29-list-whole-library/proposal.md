# Proposal

## Why

The movie list card returns at most 100 titles, so an assistant that reaches the library through Homey has to ask Kodi again for every question. With the whole list it can ask once and answer from that.

## What Changes

- A flow action that returns every movie.
- A flow action that returns every series.

## Capabilities

### New Capabilities
- `library-listing`: the whole library as text

### Modified Capabilities

None.

## Impact

- Two new flow cards. Existing flows are not affected.
