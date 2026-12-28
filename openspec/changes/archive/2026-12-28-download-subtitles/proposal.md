# Proposal

## Why

Some movies have no subtitles, and the owner sometimes watches with someone who wants them. Kodi can search for and download subtitles from its menu during playback, but not on request from Homey.

## What Changes

- A flow action that downloads a Swedish subtitle for what is playing and turns it on. It runs only when asked for; the app never downloads subtitles by itself.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `playback-control`: downloading a subtitle on request

## Impact

- One new flow card. Needs a subtitle service installed in Kodi. Kodi's subtitle window is seen on the TV during the search.
