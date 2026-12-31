# Proposal

## Why

The owner wants one flow that wakes the Nvidia Shield, starts Kodi and hands over to this app. The Android TV app can only start Kodi by opening its page in the Play Store and pressing OK without seeing the screen, next to a button that uninstalls it.

## What Changes

- A flow action that wakes an Android device and starts Kodi on it over ADB, also when Kodi is closed.

## Capabilities

### New Capabilities
- `starting-kodi`: starting Kodi on the device it runs on

### Modified Capabilities

None.

## Impact

- One new flow card and an ADB client without dependencies. Existing flows are not affected.
- Needs network debugging on the Android device, and an approval on the TV the first time.
