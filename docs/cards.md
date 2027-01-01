# The cards in Homey

What each flow card in the Kodi app does. You find the cards in Homey when you create a flow and choose Kodi.
[På svenska](kort.md)

Good to know:

- **Titles do not have to be exact.** If several movies fit equally well, the card does nothing and says which it found.
  Then add the year, such as `Dune 2021`.
- **Tags** are what a card hands over to the next cards in the flow. Tags from Then cards only work in Advanced Flow.
- **The app asks Kodi every 5 seconds**, so a flow can start a few seconds late.

## When …

| Card | Runs when | Tag |
| --- | --- | --- |
| A title started playing | Anything starts: a movie, an episode or another video | Title |
| A movie started | A movie in the library starts, not an episode | Title |
| An episode started | An episode in the library starts, also when the next one starts by itself | Title |
| Playback was paused | You pause | Title |
| Playback was resumed | Something paused goes on | Title |
| A movie was watched to the end | The movie ends, or is stopped during the last tenth | Title |
| Playback stopped | Nothing is playing any more | |

## Then: start Kodi

| Card | What it does |
| --- | --- |
| Start Kodi on Android TV | Wakes the screen, ends the screensaver and starts Kodi. If Kodi is already open, it is left alone |

Works when Kodi runs on an Android device, such as an Nvidia Shield. Prepare the device like this:

1. Turn on the developer options: press **Build** seven times under **Settings**, **Device Preferences**, **About**.
2. Turn on **Network debugging** under **Developer options**.
3. Run the card. The TV asks whether to allow debugging. Tick **Always allow** and choose OK.

While Kodi is closed, the Kodi device shows a warning, and its cards fail with a message that names this card. They do not
start Kodi themselves.

Kodi needs a few seconds to start, so put a delay before a card that plays something. Network debugging lets approved
devices control the Android device, so only approve Homey and others that you recognize.

## Then: play movies

| Card | What it does |
| --- | --- |
| Play a movie | You search and pick the movie from a list. Starts where you left off or from the beginning |
| Play a movie by title | You type the title, or use a tag |
| Show a movie's information page | Opens the movie's page in Kodi on the TV. Not while something is playing |
| Suggest an unwatched movie | Picks a random unwatched movie with at least the rating you enter. Ratings are in percent, so 7.5 on IMDb is 75. Tags: title, genre, minutes and rating |
| Play the suggested movie | Starts the latest suggestion |

## Then: play series

| Card | What it does |
| --- | --- |
| Play the next episode of a series | You pick the series from a list. Starts the first unwatched episode after the last one you have watched |
| Play the next episode of a series by name | The same, but you type the name or use a tag |
| Play an episode | You pick the series and the episode |

## Then: playlists

A playlist is a selection of episodes of a series. The lists are saved on your Homey.

| Card | What it does |
| --- | --- |
| Save a playlist of episodes | Write the episodes as `1x10, 1x13-16, s2`, where `s2` is all of season 2. The same name replaces the old list. Tags: number of episodes, and episodes missing from the library |
| Play a playlist | Goes on where the list ended, or starts over. Tag: the episode |
| Get all playlists | One line per list, with the episode that is next. Tags: the lists and how many there are |
| Delete a playlist | Removes the list, not the episodes |

## Then: control what is playing

| Card | What it does |
| --- | --- |
| Skip forward or back | Skips as many minutes as you enter |
| Change chapter | Next or previous. If the video has no chapters, Kodi takes a big step instead |
| Show a Swedish subtitle | Turns on a Swedish subtitle. If there is none, one is downloaded, which needs a subtitle service in Kodi |
| Try another Swedish subtitle | When the subtitle is out of sync |
| Turn off subtitles | Turns off subtitles |
| Stop playback | Stops |
| Show a notification | Shows a short text on the TV |

## Then: get lists

The lists are tags with one line per title.

| Card | What it gives |
| --- | --- |
| Get a list of movies | Movies that match a title, genre, year or director, at most 100. Tags: the movies, the best match and the number of matches |
| Get all movies | The whole movie library with genre, director and whether you have watched it |
| Get all series | All series with genre and how many episodes you have watched |
| Get what was added last | The newest movies or episodes |
| Get my favorite movies | The 20 movies you have watched the most. Can also be shown in Homey's timeline |

## Then: watched movies and watch counts

| Card | What it does |
| --- | --- |
| Mark a movie as watched or unwatched | Watched keeps the count if the movie is already watched. Unwatched clears it |
| Set how many times a movie has been watched | Replaces the count in Kodi. 0 makes the movie unwatched. Tags: the movie and the count before |
| Back up the watch counts | Saves the count of each watched movie on your Homey. Tags: the list and the number of movies |
| Restore the watch counts | Raises the counts that are lower in Kodi than in the backup. Tags: restored movies and movies left. Run it again if some are left |

Kodi can forget the counts when you move movies and scan the library again. Do this:

1. Run **Back up the watch counts**.
2. Move the files and run **Update the library**. Wait until Kodi is done.
3. Run **Restore the watch counts**.

The backup is in the Kodi device in Homey, and is removed with it. It covers movies, not episodes. A new backup always
keeps the highest count, so making one after Kodi has forgotten does no harm. A count that you change with a card in this
app is changed in the backup too. If you lower one in Kodi, the old count comes back when you restore.

## Then: look after the library

| Card | What it does |
| --- | --- |
| Update the library | Kodi looks for new movies and episodes in the background |
| Update one folder in the library | Looks for new files in one folder or share only. See below |
| Clean the library | Removes entries whose files are gone. **The disk or server with your movies has to be on**, or those movies may be removed from the library too |

### Update one folder

Click the folder field to see your video sources in Kodi. Type the name of one and a slash, such as `Movies/`, to see the
folders in it, and go on like that: `Movies/4K/`. The address is shown below each folder.

- **In the background**: nothing is seen on the TV. Kodi skips folders that are excluded from library updates.
- **On the TV, also if excluded**: updates the folder even if you have excluded it. Kodi can only do that from the
  screen, so the app opens the folder list for a few seconds and then goes to Kodi's home screen. Not while something is
  playing.

The folder needs a content type in Kodi, such as movies or series, or Kodi finds nothing. Kodi does one update at a time:
if one is running, the card fails and the running one goes on.

The tag Result tells whether Kodi started. For a certain answer, turn on **Allow remote control from applications on other
systems** in Kodi, under Settings > Services > Control. The card then fails if Kodi did not start. Without it, a very short
update can be missed, and the tag says so. An excluded folder that is updated in the background also counts as started,
although Kodi skips it.
