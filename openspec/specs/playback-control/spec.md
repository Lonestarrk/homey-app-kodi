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
