# Proposal

## Why

Kodi answers the same whether it started to update a folder or not, so the owner could not tell if the card did anything when there was nothing new to find.

## What Changes

- The card for updating one folder checks that Kodi started, fails if it did not, and has a tag that says what was seen.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `library-upkeep`: the card tells whether the update started

## Impact

- The existing card gets a tag and can take up to 2 seconds longer. For a certain answer, Kodi has to allow remote control from applications on other systems.
