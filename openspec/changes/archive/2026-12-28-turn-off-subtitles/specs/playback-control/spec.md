# Spec Delta

## ADDED Requirements

### Requirement: Turn off subtitles
The app SHALL offer a flow action that turns off the subtitles of what is playing. Downloaded subtitles are kept.

#### Scenario: Subtitles are on
- **WHEN** a movie is playing with subtitles and the action runs
- **THEN** no subtitles are shown, and they can be turned on again without a new download

#### Scenario: Nothing is playing
- **WHEN** nothing is playing
- **THEN** the action fails and says so
