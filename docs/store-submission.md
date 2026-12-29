# Publishing in the Homey App Store

## Before the first submission

There is already an app for Kodi in the store, by MarkS (`nl.kodi.dev.marks`). The guidelines ask developers to contact
the maker of a similar app first and look into working together. A submission that does not explain why a separate app
is needed is rejected. So contact MarkS in the [thread of that app](https://community.homey.app/t/app-pro-kodi-for-homey-pro-2023/103321),
and write the outcome in the note below.

## Steps

1. `git pull`, then `homey app validate --level publish`.
2. `homey app publish`. Choose the version, for example 1.0.0, and answer what is new.
3. Open <https://tools.developer.homey.app>, Apps SDK, My Apps. The upload is a draft.
4. Release it to Test and try it from the test link.
5. Submit it for certification, with the note. The review can take up to two weeks.

## Note to the reviewer

> This app is about the video library: it searches movies by title, genre, year or director, suggests unwatched movies by
> rating, continues series with the next unwatched episode, lists and updates the library, and handles subtitles. The
> existing Kodi app controls the player, and has no cards for the library. Both have triggers for movies, episodes and
> pauses. I contacted its developer on [DATE], and [OUTCOME]. A separate app is needed because [REASON]. The source code
> is public.

Fill in what is in brackets with what really happened, and check the comparison again: it was made on 2026-12-29 against the
store page of version 1.0.4, which was then two years old.

## Images

The store images are drawn in `docs/art`. Render `app.svg` at 1000x700 and `driver.svg` at 1000x1000, and scale them down.
