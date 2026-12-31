# Design

## Context

See proposal.md for motivation. Tried on Kodi 20.5: updating a folder without changes took 3 to 47 ms.

## Goals / Non-Goals

**Non-Goals:**
- Telling whether Kodi skipped an excluded folder. It then starts and finishes as usual (tried), and only its debug log shows more.

## Decisions

- **Kodi's event `VideoLibrary.OnScanStarted` on TCP port 9090 is the proof**, since it is sent for the shortest update too. The port is open to other systems only with a setting in Kodi.
- **`Library.IsScanningVideo` is asked repeatedly at the same time**, for when the port is closed. It can miss a short update, so not seeing one is then no failure.

## Risks / Trade-offs

- [Another update that starts in the same seconds is taken for this one] → The card already refuses while an update is running.
