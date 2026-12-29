# Spec Delta

## ADDED Requirements

### Requirement: Show a movie's page
The app SHALL offer a flow action that takes a title as text and opens that movie's information page in Kodi.

#### Scenario: Page is opened
- **WHEN** the action runs with "Amelie", the library has "Amélie" and nothing is playing
- **THEN** the page of "Amélie" is shown on the TV, and the movie does not start

#### Scenario: Something is playing
- **WHEN** something is playing
- **THEN** the action fails and says so, and playback is not covered

#### Scenario: Unclear title
- **WHEN** the title fits several movies about equally well
- **THEN** no page is opened and the error names them

#### Scenario: Page does not open
- **WHEN** Kodi does not open the page
- **THEN** the action fails and says so
