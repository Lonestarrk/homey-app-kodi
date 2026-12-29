# playback-triggers Specification

## Purpose

Starts flows on what happens in Kodi, however it was started or paused.

## Requirements

### Requirement: Trigger on pause and resume
The app SHALL start flows when playback is paused and when it is resumed, with the title.

#### Scenario: Paused and resumed
- **WHEN** a movie is paused and then resumed
- **THEN** each trigger runs once

### Requirement: Trigger on movies
The app SHALL start flows when a movie in the library starts and when one has been watched to the end, with the title. Episodes SHALL NOT start them.

#### Scenario: Stopped during the credits
- **WHEN** a movie is stopped with less than a tenth left
- **THEN** it counts as watched to the end

#### Scenario: Stopped early
- **WHEN** a movie is stopped halfway
- **THEN** only the trigger for stopped playback runs

#### Scenario: Kodi was away
- **WHEN** Kodi is turned off near the end of a movie and turned on the next day
- **THEN** the movie is not reported as watched to the end
