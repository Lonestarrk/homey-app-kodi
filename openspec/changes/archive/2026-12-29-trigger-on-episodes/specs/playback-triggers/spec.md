# Spec Delta

## ADDED Requirements

### Requirement: Trigger on episodes
The app SHALL start flows when an episode in the library starts, with the title. Movies SHALL NOT start them.

#### Scenario: Next episode
- **WHEN** an episode ends and the next one starts by itself
- **THEN** the trigger runs for the new episode

#### Scenario: Movie
- **WHEN** a movie starts
- **THEN** the trigger for episodes does not run
