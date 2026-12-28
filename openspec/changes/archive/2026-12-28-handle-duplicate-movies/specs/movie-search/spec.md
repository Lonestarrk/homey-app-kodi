# Spec Delta

## ADDED Requirements

### Requirement: Treat copies as one movie
The app SHALL treat library entries with the same title and year as one movie, unless their IMDb ids show that they are different movies.

#### Scenario: Several copies
- **WHEN** the library has three copies of "Avatar" from 2009
- **THEN** it is listed once, and it can be played by title

#### Scenario: Different movies with the same title
- **WHEN** two movies have the same title but different years
- **THEN** they are still two movies

### Requirement: Play the best copy
The app SHALL play the copy with the highest resolution among those whose files exist, however the movie was chosen.

#### Scenario: Different resolutions
- **WHEN** a movie has copies in 1080p and 4K
- **THEN** the 4K copy starts

#### Scenario: File has been moved
- **WHEN** the file of the 4K copy is gone but its entry is still in the library
- **THEN** the 1080p copy starts

### Requirement: Name every movie
The app SHALL show a movie without a title by its file name.

#### Scenario: No title
- **WHEN** Kodi has no title for a movie
- **THEN** lists show the file name without its extension, and the movie can be found and played by it
