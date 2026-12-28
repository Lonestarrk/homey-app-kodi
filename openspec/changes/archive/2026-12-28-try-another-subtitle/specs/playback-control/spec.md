# Spec Delta

## ADDED Requirements

### Requirement: Try another Swedish subtitle
The app SHALL offer a flow action that downloads and shows the next Swedish search result that the app has not already tried for what is playing.

#### Scenario: Downloaded subtitle is out of sync
- **WHEN** the first result is shown and the action runs
- **THEN** the second result is downloaded and shown instead

#### Scenario: The file's own subtitle is out of sync
- **WHEN** the subtitle in the movie file is shown and the action runs
- **THEN** the first result is downloaded and shown instead

#### Scenario: All have been tried
- **WHEN** every result has been tried
- **THEN** the action fails and says so, and the next run starts over from the first result

#### Scenario: Another movie
- **WHEN** another movie is started
- **THEN** the search starts from the first result again
