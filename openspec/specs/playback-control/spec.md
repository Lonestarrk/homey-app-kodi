# playback-control Specification

## Purpose

Lets flows control what is playing in Kodi, beyond the standard play, pause and volume controls that Homey provides for the device.

## Requirements

### Requirement: Change chapter
The app SHALL offer a flow action that goes to the next or previous chapter of the playing video.

#### Scenario: Next chapter
- **WHEN** a video with chapters is playing and the action runs with "next"
- **THEN** playback continues from the next chapter

#### Scenario: No chapters
- **WHEN** the video has no chapters
- **THEN** Kodi takes a big step in the chosen direction

#### Scenario: Nothing is playing
- **WHEN** nothing is playing
- **THEN** the action fails and says so

### Requirement: Skip by time
The app SHALL offer a flow action that skips a chosen number of minutes forward or back in what is playing.

#### Scenario: Skip forward
- **WHEN** a movie is at 10 minutes and the action runs with 5 minutes forward
- **THEN** it continues from about 15 minutes

#### Scenario: Skip back past the start
- **WHEN** a movie is at 2 minutes and the action runs with 5 minutes back
- **THEN** it continues from the start

#### Scenario: Skip past the end
- **WHEN** less time is left than the action would skip
- **THEN** the action fails and says so, and playback continues where it was

#### Scenario: Nothing is playing
- **WHEN** nothing is playing
- **THEN** the action fails and says so

### Requirement: Download a Swedish subtitle on request
The app SHALL offer a flow action that finds a Swedish subtitle for what is playing through Kodi's own subtitle search, downloads it and shows it. The app SHALL NOT download subtitles unless the action is run.

#### Scenario: Subtitle found
- **WHEN** a movie is playing and the action runs
- **THEN** the first Swedish result is downloaded and shown, and the movie continues

#### Scenario: Movie is started
- **WHEN** a movie without subtitles is started
- **THEN** nothing is downloaded

#### Scenario: No subtitle found
- **WHEN** the search has no Swedish result
- **THEN** the action fails and says so, and the search window is closed

#### Scenario: No subtitle service
- **WHEN** no subtitle service is installed in Kodi
- **THEN** the action fails and says so

#### Scenario: Download fails
- **WHEN** Kodi cannot download the chosen subtitle
- **THEN** the action fails and says so

#### Scenario: Slow search
- **WHEN** the search takes longer than a flow card may run
- **THEN** it goes on after the card has finished, and a failure is shown on the TV

### Requirement: Leave Kodi's subtitle languages as they were
The app SHALL restore Kodi's setting for subtitle languages after the search, also when it fails.

#### Scenario: Other languages are chosen in Kodi
- **WHEN** Kodi is set to search for English subtitles and the action runs
- **THEN** the setting is English again afterwards

### Requirement: Use an existing Swedish subtitle first
The action for Swedish subtitles SHALL turn on a Swedish subtitle that what is playing already has, in the file or beside it, and SHALL search only when there is none. Forced subtitles, which cover only some lines, do not count.

#### Scenario: The file has a Swedish subtitle
- **WHEN** the movie has a Swedish subtitle that is off and the action runs
- **THEN** it is turned on and no search is made

#### Scenario: Only a forced Swedish subtitle
- **WHEN** the only Swedish subtitle is a forced one
- **THEN** a full subtitle is searched for

#### Scenario: Several Swedish subtitles
- **WHEN** there is both an ordinary one and one for the hard of hearing
- **THEN** the ordinary one is used

### Requirement: Try another Swedish subtitle
The app SHALL offer a flow action that downloads and shows the next Swedish search result that the app has not already tried for what is playing.

#### Scenario: Downloaded subtitle is out of sync
- **WHEN** the first result is shown and the action runs
- **THEN** the second result is downloaded and shown instead

#### Scenario: The file's own subtitle is out of sync
- **WHEN** the subtitle in the movie file is shown and the action runs
- **THEN** the first result is downloaded and shown instead

#### Scenario: All have been tried
- **WHEN** every result has been tried
- **THEN** the action fails and says so, and the next run starts over from the first result

#### Scenario: Another movie
- **WHEN** another movie is started
- **THEN** the search starts from the first result again

### Requirement: Turn off subtitles
The app SHALL offer a flow action that turns off the subtitles of what is playing. Downloaded subtitles are kept.

#### Scenario: Subtitles are on
- **WHEN** a movie is playing with subtitles and the action runs
- **THEN** no subtitles are shown, and they can be turned on again without a new download

#### Scenario: Nothing is playing
- **WHEN** nothing is playing
- **THEN** the action fails and says so
