# Design

## Context

See proposal.md for motivation.

## Goals / Non-Goals

**Non-Goals:**
- Starting Kodi on other systems than Android.
- Wireless debugging with pairing codes, which is another protocol.

## Decisions

- **The card belongs to the app, not to the device**, because Homey refuses to run the cards of an unavailable device, and it is unavailable exactly when Kodi is closed.
- **Only the wakeup key is sent**, since it does nothing on a screen that is awake. No other key is pressed.
- **Kodi is not started again if it is in front**, so that playback is not disturbed.
- **The approval goes on in the background** when it takes longer than a card may run.
- **The key is kept in the app's settings on the Homey**, so that Android asks only once.

## Risks / Trade-offs

- [Network debugging lets approved devices control the Android device] → The documentation says so. Android asks before it accepts a new key.
- [Only tested against a fake Android] → The key format is checked against another ADB implementation, and errors say what to check.
