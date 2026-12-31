# homey-app-kodi

A Homey app for searching your Kodi library and starting movies and episodes.

## What it does

Every card is explained in [docs/cards.md](docs/cards.md), and in Swedish in [docs/kort.md](docs/kort.md).

Flow actions:

- **Start Kodi on Android TV**: wakes the device and starts Kodi, also when it is closed. Needs network debugging on the Android device; see [the preparations](docs/cards.md#then-start-kodi), and [CLAUDE.md](CLAUDE.md) for how to call it from another integration
- **Play a movie**: search by title, genre, year or director, and resume or start over
- **Play a movie by title**: takes text, so it works with tags. Small mistakes are fine, but it fails rather than
  guesses if several titles fit
- **Show a movie's information page** in Kodi on the TV, by title. Not while something is playing
- **Get a list of movies**: the matches as tags, for Advanced Flow
- **Get all movies** and **Get all series**: the whole library as a tag, one line per title. Movies have genre, director
  and whether they are watched; series have genre and how many episodes are watched
- **Get what was added last**: movies or episodes, newest first
- **Mark a movie as watched or unwatched**, by title
- **Set how many times a movie has been watched**, by title
- **Back up the watch counts** and **Restore the watch counts**. Kodi forgets them when movies are moved and scanned again
- **Update the library** and **Clean the library**. Cleaning removes entries whose files are gone, so the disk or server
  with your movies has to be on
- **Update one folder**: pick a source or a folder in it. Can also update a folder that is excluded from library updates
- **Get my favorite movies**: the 20 movies you have watched the most, with and without how many times, as tags or in
  Homey's timeline
- **Suggest an unwatched movie**: by genre and lowest rating on Rotten Tomatoes, IMDb, Metacritic, TMDB or the average.
  It can be shown on the TV: Kodi opens the movie's page, or shows a notification if something is playing
- **Play the suggested movie**
- **Skip forward or back** a number of minutes
- **Show a Swedish subtitle** for what is playing. If the movie has none, one is downloaded. That needs a subtitle
  service in Kodi, such as OpenSubtitles.com, and its search is seen on the TV for a few seconds
- **Try another Swedish subtitle**, when the first one is out of sync
- **Turn off subtitles**
- **Change chapter**: next or previous, or a big step if the video has no chapters
- **Play the next episode of a series**, picked from a list or by name as text
- **Play an episode**
- **Save a playlist** of episodes of a series, such as `1x10, 1x13-16, s2`, under a name of its own. `s2` is all of
  season 2. Episodes that are not in the library are kept, and played once they are
- **Play a playlist**: go on where you left it, or from the beginning. The episodes are put in Kodi's queue
- **Get all playlists** and **Delete a playlist**
- **Stop playback**
- **Show a notification**

Flow triggers: a title started playing, playback was paused, resumed or stopped, a movie started, an
episode started, and a movie was watched to the end. The app asks Kodi every 5 seconds, so a flow can start a few seconds
late.

If a movie is in the library more than once, the copy with the highest resolution is played. Copies whose files are gone
are skipped.

The device also has play/pause, next, previous, volume, mute and what is playing now.

## Playlists

Playlists are saved on your Homey, in the Kodi device, because Kodi cannot save them for other apps. Removing the device
removes them. The app remembers how far you have come in the playlist you started last, also when you have seen the
episodes before. An episode counts as finished when 90 percent of it has been played.

## Watch counts

The backup is saved on your Homey, in the Kodi device, and is removed with it. It covers movies, not episodes. Movies are
recognised by IMDb id, or else by title and year. A new backup keeps the higher count for each movie, so making one after
Kodi has lost the counts does no harm. A count that you change with a card in this app is changed in the backup too, but
one that you lower in Kodi itself comes back when you restore.

## Ratings

Ratings are in percent, so 7.5 on IMDb is 75. They come from your Kodi library (Kodi 17 or later), and which ones it
has depends on the scraper you use. Rotten Tomatoes is often missing. To look up missing ratings, get a free key at
[omdbapi.com](https://www.omdbapi.com/apikey.aspx) and enter it in the device settings. The app then sends the IMDb id,
or the title and year, of movies without a rating to OMDb. Without a key, nothing is sent outside your network.

## Install

Requires a Homey Pro or Homey Pro mini, and [Node.js](https://nodejs.org) on your computer.

```sh
npm install --global homey
git clone https://github.com/Lonestarrk/homey-app-kodi
cd homey-app-kodi
homey login
homey select
homey app install
```

In Kodi, go to Settings > Services > Control and turn on "Allow remote control via HTTP". Set a username and a
password there. Then add the Kodi device in the Homey app. It looks for Kodi on your network and fills in the address;
enter the username and password. If Kodi is not found, enter its IP address and port too.
Give Kodi a fixed IP address in your router, or update the address in the device settings when it changes.

The password is stored in the device settings on your Homey, and is sent to Kodi over plain HTTP on your own network.

## Development

`npm test` runs the tests against a fake Kodi server. `homey app validate` checks the manifest.
`app.json` is generated from `.homeycompose` and `drivers/*/`, so do not edit it by hand.

Changes are planned with [OpenSpec](https://github.com/Fission-AI/OpenSpec): `openspec/specs` says what the app does, and
`openspec/changes` holds the proposal, design and tasks of each change.

This project is not affiliated with Kodi, Homey, OMDb or the rating services.
