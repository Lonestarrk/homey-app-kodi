# Spec Delta

## ADDED Requirements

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
