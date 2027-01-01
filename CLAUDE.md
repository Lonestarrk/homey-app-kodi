# Kodi Library for Homey

Homey app (SDK 3, plain JavaScript, no dependencies) that searches a Kodi library and controls playback from flows.
README.md describes the features and the installation.

## Working here

- The owner speaks Swedish: answer in Swedish. Code, comments, commits and specs are in English. Every text a user of
  the app sees exists in both Swedish and English.
- Commit directly to `main`, without pull requests.
- The repository is public: no addresses, passwords, keys or viewing habits in it.
- Plan changes with OpenSpec, proposal first: propose, build, tick off the tasks, archive, commit. Install it with
  `npm install -g @fission-ai/openspec`, and run `openspec init --tools claude .` if its skills are missing.
- The owner prefers a working app over discussion, and tests in larger batches.

## Commands

```sh
npm test                       # against a fake Kodi server
homey app validate             # also regenerates app.json from .homeycompose and drivers/*/; never edit it by hand
homey app run                  # runs on the owner's Homey and shows the log; stops when the command stops
homey app install              # installs it for good
openspec validate --all --strict
```

`homey` comes from `npm install -g homey`. The owner has to do `homey login` and `homey select` themselves.

## Layout

- `lib/KodiClient.js` JSON-RPC over HTTP; `lib/search.js` title search that tolerates mistakes, and next episode;
  `lib/ratings.js` ratings from Kodi and OMDb.
- `lib/copies.js` merges copies of a movie when the list is read; `KodiClient.bestCopy` picks the one to play.
- `lib/playlists.js` reads episode lists such as "1x10, 1x13-16, s2"; the playlists are in the device's store.
- `lib/watchcounts.js` the backup of how many times movies have been watched, also in the device's store.
- `lib/folders.js` finds a folder among Kodi's video sources from text such as "Movies/4K".
- `lib/AdbClient.js` runs a command on Android TV with network debugging; `lib/startKodi.js` is that command;
  `.homeycompose/flow` has the card that uses it.
- `drivers/kodi/driver.js` connects the flow cards and pairing; `device.js` does the work and polls Kodi every 5 seconds.
- `drivers/kodi/driver.flow.compose.json` the cards; `docs/cards.md` and
  `docs/kort.md` explain them to the user, and are updated with them; `locales/` other texts; `openspec/specs` what the app shall do.

## Starting Kodi: what an integration has to know

For anyone, person or AI, who calls the card `homey:app:com.lonestarrk.kodi:start_kodi` ("Start Kodi on Android TV").

Before it can work:
1. Kodi runs on an Android device (package `org.xbmc.kodi`), and the Kodi device in Homey has that device's IP address.
2. **Network debugging** is on under Developer options there. USB debugging alone is not enough. The app uses port 5555
   and the classic ADB protocol, not Wireless debugging with a pairing code.
3. The Android device is reachable: awake, or in a standby that keeps the network up. It cannot be started from power off.
4. A person has approved the Homey on the TV, with "Always allow". This is asked the first time, and again if the app is
   reinstalled from scratch, since the key is in the app's settings. Nobody but the person at the TV can answer it.

Calling it:
- The argument `kodi` is an autocomplete value. Look it up and pass the whole object.
- While Kodi is closed, every card of the Kodi device fails with `kodi_closed`, which names this card. The device stays
  available, with a warning. Until 2026-12-31 it became unavailable, and Homey refused its cards ("not available").
- It answers within 10 seconds, when Android has accepted the start. Kodi needs longer: wait about 15 seconds, or until the
  warning on the Kodi device is gone, before a card that plays something. Then playback cards can be used as usual.
- It is safe to call at any time: an open Kodi is not restarted, and playback is not touched.

When it fails:
| Error (key in `locales/`) | Meaning | What to do |
| --- | --- | --- |
| `adb_approve` | The TV is waiting for an answer | Ask the person to approve, then run the card again |
| `adb_unreachable` | No answer on port 5555 | Check the power, the IP address and Network debugging |
| `kodi_not_started` | Kodi did not come to the front | Read what Android answered, in parentheses, and check that Kodi is installed |
| `kodi_closed` (from the device's cards) | Nothing answered at Kodi's address | Run this card, wait, and run the device's card again |
| `no_device` | The chosen Kodi device was removed | Look up the argument again |

Status 2026-12-31: works on the owner's Nvidia Shield, from another app and from standby. From standby, a flow that turned on
the Shield, waited 5 seconds and ran this card had Kodi answering within 20 seconds. Android's own screensaver and Kodi's are
not tried. If no question shows on the TV, turn Network debugging off and on. Network debugging gives approved devices full control of the Android device, so never ask a person to approve a question that this card did not cause.

## Learned from a real Kodi

- `GUI.ActivateWindow` with `videodb://movies/titles/<id>?showinfo=true` opens a movie's page. Kodi does not document it.
- An open page has to be closed first, or it keeps showing the old movie and covers a video that starts.
- An open Kodi dialog blocks the page; the app then shows a notification instead.
- Homey: pairing pages run their script directly with the global `Homey`. `onHomeyReady` is only for settings pages.
- `Files.GetFileDetails` with `media: files` fails for a missing file, or gives an empty name and size 0; with `media: video` it answers anyway.
- The subtitle window closes both when a download works and when it fails, but then Kodi shows a message (window 10107).
- Homey refuses device cards while the device is unavailable, before the app's code runs, so its
  message cannot be changed. That is why a closed Kodi is a warning; only other errors, such as a wrong password, make it unavailable.
- On an Nvidia Shield, the Android TV app for Homey could not start Kodi by its package name or `market://launch`.
- `VideoLibrary.Scan` skips a folder that is excluded from library updates, even when it is asked for. Only the action
  `scanitem` on the selected folder includes it (tried on 20.5). To select a folder, the app
  opens its parent and moves the selection: going up only selects a source, because Kodi 20 and 21 remember the address of any other folder as
  written but compare it in lower case. Not tried with other views than the list, or while Android has Kodi in the background. Asking for a scan while one runs stops it.
- Updating a folder without changes takes a few milliseconds, too short to be sure to see by asking. The event on port 9090 always comes, also
  when an excluded folder is skipped. What happened to each folder is only in Kodi's debug log.
- A movie gets a new id when it is refreshed in Kodi.

## Handover, 2026-12-28

Everything the owner asked for is built and on `main`; no OpenSpec change is open.

Tried on Kodi 20.5 on Linux with a small test library: movie list, favorites, suggestions by rating, inexact titles, next
episode by series name, pause, chapters both ways, notifications with a poster and the information page.

On the owner's Homey, the same day: pairing works, and the movie list is read from a library of about a thousand movies.
That run found duplicate movies and one without a title; both are handled since, but not tried again on the Homey.

Not tried yet:
1. The remaining flow cards and the device controls on the Homey, and the timeline text from the favorites card.
2. OMDb with a real key, including how many lookups fit in the time limit of a card.
3. Other Kodi versions and skins.

Next step: `git pull`, start `homey app run` again, and try the cards that are left. Fix what fails, and add a test for
it. When it works, run `homey app install`. Publishing is described in `docs/store-submission.md`.

Also open: the description of the repository on GitHub was empty when last checked. The owner wants
"Homey app for searching and playing movies in Kodi".

Decided against: tips about movies that are not in the library. The owner asks Claude for those instead. They should
have good ratings (IMDb, Rotten Tomatoes and similar) and be available on Blu-ray, or possibly streaming. The favorites
and movie list cards show what the owner likes and already has.
