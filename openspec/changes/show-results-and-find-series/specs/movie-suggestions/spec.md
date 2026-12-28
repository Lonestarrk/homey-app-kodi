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

#### Scenario: New suggestion
- **WHEN** the information page of an earlier suggestion is still open
- **THEN** it is replaced by the page of the new suggestion

#### Scenario: Existing flow
- **WHEN** a flow made before the option existed runs
- **THEN** nothing is shown on the TV
