# Design

## Decisions

- **A warning instead of unavailable**, because Homey refuses the cards of an unavailable device before the app's code runs, with a message the app cannot change.
- **Kodi is not started by the other cards.** Starting needs Android and network debugging, which not every user has, and should not come as a surprise.
- **A quick question first.** If Kodi did not answer last time, a card asks it again for at most 3 seconds, so that the message comes within the 10 seconds a card has, and a Kodi that was just started works at once.
- **Playing is turned off after three missed answers**, not one, so that a short network problem does not run flows.

## Risks

- Flows that depend on the device being unavailable no longer see that.
