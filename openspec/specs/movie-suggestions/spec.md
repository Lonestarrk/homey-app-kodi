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

### Requirement: Show the suggestion on the TV
The suggestion action SHALL let the user choose to show the suggested movie on the TV. It SHALL open the movie's information page in Kodi when nothing is playing, and SHALL only show a notification with title, year and rating when something is playing.

#### Scenario: Nothing is playing
- **WHEN** the action runs with the option on and nothing is playing
- **THEN** Kodi opens the movie's information page

#### Scenario: Something is playing
- **WHEN** the action runs with the option on during a movie
- **THEN** the movie keeps playing in view and Kodi shows a notification with the title, year and rating

#### Scenario: Page does not open
- **WHEN** nothing is playing but the information page does not come up
- **THEN** Kodi shows the notification instead

#### Scenario: New suggestion
- **WHEN** the information page of an earlier suggestion is still open
- **THEN** it is replaced by the page of the new suggestion

#### Scenario: Suggestion is played
- **WHEN** a movie or episode is started from a flow while the information page is open
- **THEN** the page closes, so that it does not cover the video

#### Scenario: Existing flow
- **WHEN** a flow made before the option existed runs
- **THEN** nothing is shown on the TV

### Requirement: Count a movie as watched if any copy is
The app SHALL NOT suggest a movie if any copy of it in the library has been watched.

#### Scenario: Old copy was watched
- **WHEN** the 1080p copy has been watched and a new 4K copy has not
- **THEN** the movie is not suggested
