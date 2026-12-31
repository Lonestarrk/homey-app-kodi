# Proposal

## Why

On a real Nvidia Shield the card said that Kodi had started when it had not.

## What Changes

- The action succeeds only if Kodi is in front afterwards, tries a second way to start it, and otherwise says what Android answered.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `starting-kodi`: a start that does not work is an error

## Impact

- The card can take a few seconds longer. Existing flows are not affected.
