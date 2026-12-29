# library-listing Specification

## Purpose

Lets an assistant or a flow read the whole Kodi library at once, movies and series apart.

## Requirements

### Requirement: List every movie
The app SHALL offer a flow action that returns all movies in the library, each with title, year, genre, director and whether it is watched, and the number of movies.

#### Scenario: Large library
- **WHEN** the library has 1500 movies and the action runs
- **THEN** it returns all 1500, one per line

#### Scenario: No movies
- **WHEN** the library has no movies
- **THEN** the action fails and says so

### Requirement: List every series
The app SHALL offer a separate flow action that returns all series in the library, each with title, year, genre and how many of its episodes are watched, and the number of series.

#### Scenario: Only series are read
- **WHEN** the action runs
- **THEN** it returns the series without reading the movies

#### Scenario: No series
- **WHEN** the library has no series
- **THEN** the action fails and says so

### Requirement: List what was added last
The app SHALL offer a flow action that returns the movies or episodes that were added last, newest first, up to a chosen number.

#### Scenario: New movies
- **WHEN** the action runs for 10 movies
- **THEN** it returns the 10 that were added last, newest first
