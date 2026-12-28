# Spec Delta

## ADDED Requirements

### Requirement: Count a movie as watched if any copy is
The app SHALL NOT suggest a movie if any copy of it in the library has been watched.

#### Scenario: Old copy was watched
- **WHEN** the 1080p copy has been watched and a new 4K copy has not
- **THEN** the movie is not suggested
