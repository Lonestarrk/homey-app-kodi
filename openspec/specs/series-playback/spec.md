# series-playback Specification

## Purpose

Lets a flow start a series from its name as text, also when the name is misspelled or misheard.

## Requirements

### Requirement: Play the next episode by series name
The app SHALL offer a flow action that takes the name of a series as text and plays its next unwatched episode.

#### Scenario: Misspelled name
- **WHEN** the action runs with "Brakeing Bad" and the library has "Breaking Bad"
- **THEN** the next unwatched episode of "Breaking Bad" starts

#### Scenario: Unclear name
- **WHEN** the name fits several series about equally well
- **THEN** nothing starts and the error names them

#### Scenario: Everything is watched
- **WHEN** the series has no unwatched episodes
- **THEN** the action fails and says so
