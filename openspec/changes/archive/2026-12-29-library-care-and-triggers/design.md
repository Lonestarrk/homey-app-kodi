# Design

## Context

See proposal.md for motivation. The app asks Kodi for its state every 5 seconds.

## Goals / Non-Goals

**Non-Goals:**
- Marking episodes and series.
- Removing series without episodes.
- Triggers without delay, which need a second connection to Kodi.

## Decisions

- **A movie counts as finished when it stops after 90 % of its length**, because people stop it during the credits.
- **Nothing is reported as finished if Kodi was away for more than 30 seconds**, so lights do not come on the next day.
- **A watched movie keeps its number of viewings** when it is marked as watched again, since the favorites use it.
- **Scan and clean run without dialogs**, so that Kodi works in the background and the card finishes in time.

## Risks / Trade-offs

- [Cleaning while the disk with the movies is off may remove them from the library] → The card's hint and the README say so.
- [A pause shorter than 5 seconds can be missed] → Accepted.
- [Only tested against a fake Kodi] → The owner tries the cards on the Homey.
