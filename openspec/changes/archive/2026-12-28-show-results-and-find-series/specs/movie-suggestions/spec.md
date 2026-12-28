# Spec Delta

## ADDED Requirements

### Requirement: Show the suggestion on the TV
The suggestion action SHALL let the user choose to show the suggested movie on the TV. It SHALL open the movie's information page in Kodi when nothing is playing, and SHALL only show a notification with title, year and rating when something is playing.

#### Scenario: Nothing is playing
- **WHEN** the action runs with the option on and nothing is playing
- **THEN** Kodi opens the movie's information page

#### Scenario: Something is playing
- **WHEN** the action runs with the option on during a movie
- **THEN** the movie keeps playing in view and Kodi shows a notification with the title, year and rating

#### Scenario: Page does not open
- **WHEN** nothing is playing but the information page does not come up
- **THEN** Kodi shows the notification instead

#### Scenario: New suggestion
- **WHEN** the information page of an earlier suggestion is still open
- **THEN** it is replaced by the page of the new suggestion

#### Scenario: Suggestion is played
- **WHEN** a movie or episode is started from a flow while the information page is open
- **THEN** the page closes, so that it does not cover the video

#### Scenario: Existing flow
- **WHEN** a flow made before the option existed runs
- **THEN** nothing is shown on the TV
