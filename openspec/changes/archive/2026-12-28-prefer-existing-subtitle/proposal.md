# Proposal

## Why

Many movie files already have Swedish subtitles. The card for Swedish subtitles then searches and downloads for no reason.

## What Changes

- The card turns on a Swedish subtitle that is already there, and downloads one only if there is none.
- The card is renamed to "Show a Swedish subtitle". Its id is the same, so flows keep working.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `playback-control`: an existing Swedish subtitle is used first

## Impact

- The existing card. No subtitle service is needed when the movie already has the subtitle.
