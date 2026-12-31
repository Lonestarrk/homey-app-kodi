# Proposal

## Why

The library can only be updated as a whole. Folders that are excluded from library updates in Kodi are then skipped, and there is no way to update just one of them from Homey.

## What Changes

- A flow action that updates one folder or share, picked by browsing Kodi's video sources while typing.
- It can also update a folder that is excluded from library updates, by way of the TV screen.
- An update is not started while Kodi is already updating, because Kodi would then stop the one that is running.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `library-upkeep`: update one folder, and never interrupt an update

## Impact

- One new card. The card that updates the whole library now fails, instead of stopping Kodi, while an update is running.
