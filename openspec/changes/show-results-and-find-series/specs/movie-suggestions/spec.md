# Spec Delta

## ADDED Requirements

### Requirement: Show the suggestion on the TV
The suggestion action SHALL let the user choose to show the suggested movie and its rating as a notification in Kodi.

#### Scenario: Shown on the TV
- **WHEN** the action runs with the option on
- **THEN** Kodi shows the title, year and rating of the suggestion

#### Scenario: Existing flow
- **WHEN** a flow made before the option existed runs
- **THEN** nothing is shown on the TV
