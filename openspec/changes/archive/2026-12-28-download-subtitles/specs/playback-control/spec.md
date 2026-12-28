# Spec Delta

## ADDED Requirements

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
