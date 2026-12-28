# movie-suggestions Specification

## Purpose

Gives the user tips about well rated movies in their own library that they have not watched yet, and lets them start the tip.

## Requirements

### Requirement: Suggest an unwatched movie
The app SHALL offer a flow action that picks a random unwatched movie from the library, optionally in a genre, and returns its title, genre, length and rating.

#### Scenario: Genre is given
- **WHEN** the action runs with the genre "sci-fi"
- **THEN** it returns an unwatched movie in that genre

#### Scenario: Asked again
- **WHEN** the action runs again with the same choices
- **THEN** it returns another movie, until every match has been suggested

#### Scenario: Everything is watched
- **WHEN** no unwatched movie matches
- **THEN** the action fails and says so

### Requirement: Require a rating
The action SHALL only suggest movies rated at least as high as the chosen percentage on the chosen source: Rotten Tomatoes (critics), IMDb, Metacritic, TMDB or the average of the known ratings.

#### Scenario: Good on the chosen source
- **WHEN** the lowest rating is 80 on IMDb
- **THEN** only movies with at least 8.0 on IMDb are suggested

#### Scenario: Ratings are missing
- **WHEN** no matching movie has a rating from the chosen source
- **THEN** the action fails and explains how to get ratings

### Requirement: Look up missing ratings
The app SHALL look up ratings that Kodi lacks at OMDb if the user has entered an OMDb key, and SHALL NOT contact OMDb without one.

#### Scenario: Key is entered
- **WHEN** Kodi has no Rotten Tomatoes rating for a movie and OMDb has a high enough one
- **THEN** the movie can be suggested

#### Scenario: No key
- **WHEN** no key is entered
- **THEN** nothing is sent outside the local network

### Requirement: Play the suggestion
The app SHALL offer a flow action that plays the movie suggested last, also from another flow.

#### Scenario: Suggestion exists
- **WHEN** a movie has been suggested and the action runs
- **THEN** that movie starts

#### Scenario: No suggestion
- **WHEN** nothing has been suggested since the app started
- **THEN** the action fails and says so
