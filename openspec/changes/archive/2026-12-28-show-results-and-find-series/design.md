# Design

## Context

See proposal.md for motivation. The title search already works on any item with a title and year, and the app can already show notifications in Kodi.

## Goals / Non-Goals

**Goals:**
- Make suggestions, favorites and series usable from standard flows.

**Non-Goals:**
- Choosing a certain episode by text.

## Decisions

- **TV for the suggestion, timeline for the list.** A Kodi notification is one short line that disappears; a list does not fit there.
- **The information page is opened with `GUI.ActivateWindow`** on the videos window, with the path `videodb://movies/titles/<id>?showinfo=true` and `return`. Tried on Kodi 20.5 with the default skin; the same code is in the sources of Kodi 21 and the development version.
- **An open information page is closed first** with `Input.Back` when the current window is 12003, because Kodi otherwise keeps showing the old movie. It is also closed before something is played, or it would cover the video.
- **The app checks that the page came up**, by asking for the current window for up to 2.5 seconds, and otherwise shows the notification. The notification stays for 10 seconds and has the movie's poster.
- **A dialog with buttons was considered**, but Kodi's remote API has none, so it would need an add-on that the user installs.
- **Showing never fails or delays the card**, so the suggestion can still be used if the TV is busy.
- **Options are off by default**, so existing flows behave as before.
- **Series reuse the movie title search**, with the same limits, instead of rules of their own.

## Risks / Trade-offs

- [Homey itself is not part of any test] → Everything towards Kodi was tried on a real Kodi 20.5; cards and the timeline remain for the owner to try.
- [`showinfo` is not documented by Kodi and may change] → If the page cannot be opened, the notification is shown instead.
- [A Kodi question or another dialog on the screen blocks the page] → Nothing happens on the TV; the suggestion is still remembered.
- [Kodi cuts long notification texts] → Only title, year and rating are shown.
