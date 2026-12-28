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
- `drivers/kodi/driver.js` connects the flow cards and pairing; `device.js` does the work and polls Kodi every 5 seconds.
- `drivers/kodi/driver.flow.compose.json` the cards; `locales/` other texts; `openspec/specs` what the app shall do.

## Learned from a real Kodi

- `GUI.ActivateWindow` with `videodb://movies/titles/<id>?showinfo=true` opens a movie's page. Kodi does not document it.
- An open page has to be closed first, or it keeps showing the old movie and covers a video that starts.
- An open Kodi dialog blocks the page; the app then shows a notification instead.
- Homey: pairing pages run their script directly with the global `Homey`. `onHomeyReady` is only for settings pages.
- A movie gets a new id when it is refreshed in Kodi.

## Handover, 2026-12-28

Everything the owner asked for is built and on `main`; no OpenSpec change is open.

Tried on Kodi 20.5 on Linux with a small test library: movie list, favorites, suggestions by rating, inexact titles, next
episode by series name, pause, chapters both ways, notifications with a poster and the information page.

Not tried yet:
1. Anything on a Homey beyond opening the pairing page. Its Connect button did nothing on the first run, which is
   fixed but not tried again; finding Kodi with mDNS is only tested with made-up results. Then the flow cards, device controls, and the timeline text from the favorites card.
2. OMDb with a real key, including how many lookups fit in the time limit of a card.
3. Other Kodi versions and skins, and a library of normal size.

Next step: the first run on the owner's Homey.
1. Check that Node.js and the Homey CLI are installed, and that the computer is on the same network as the Homey.
2. In Kodi, turn on control via HTTP with a username and password.
3. Run `homey app run`, and let the owner add the Kodi device in the Homey app.
4. Try each card and read the log. Fix what fails, and add a test for it.
5. When it works, run `homey app install`. Publishing comes later, with `homey app publish`.

Also open: the description of the repository on GitHub was empty when last checked. The owner wants
"Homey app for searching and playing movies in Kodi".

Decided against: tips about movies that are not in the library. The owner asks Claude for those instead. They should
have good ratings (IMDb, Rotten Tomatoes and similar) and be available on Blu-ray, or possibly streaming. The favorites
and movie list cards show what the owner likes and already has.
