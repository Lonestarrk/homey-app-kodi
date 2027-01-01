# Proposal

## Why

When Kodi is closed, a card such as "Play a movie by title" fails with Homey's own message that the device is not available. Neither a person nor an AI learns from it that Kodi can be started with another card.

## What Changes

- The cards and controls of the device fail with a message that Kodi is probably closed, and that names the card that starts it.
- A closed Kodi is shown as a warning on the device, which stays available. Kodi is not started automatically.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `starting-kodi`: what the cards say when Kodi is closed

## Impact

- The device is no longer greyed out in Homey while Kodi is closed. Other errors, such as a wrong password, still make it unavailable.
