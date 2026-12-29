# movie-search Specification

## Purpose

Lets a flow find, list and play movies in the Kodi library from a search text or title that may be misspelled, misheard or incomplete.

## Requirements

### Requirement: List movies
The app SHALL offer a flow action that searches the library by title, genre, year or director and returns the matching movies, the best match and the number of matches.

#### Scenario: Matches are listed
- **WHEN** the action runs with "alien" and at most 1 movie
- **THEN** it returns one title with its year, and the total number of matches

#### Scenario: Empty search
- **WHEN** the action runs without a search text
- **THEN** it lists the library in title order, up to the chosen number

#### Scenario: Nothing matches
- **WHEN** no movie matches or resembles the search text
- **THEN** it returns an empty list and the count 0

### Requirement: Tolerate inexact titles
The app SHALL find movies whose titles resemble the given text when no movie matches it exactly.

#### Scenario: Misspelled title
- **WHEN** the user plays "Intersteler" and the library has "Interstellar"
- **THEN** "Interstellar" starts

#### Scenario: Sequel number written differently
- **WHEN** the user plays "Rocky 4" and the library has "Rocky IV"
- **THEN** "Rocky IV" starts

#### Scenario: Another sequel
- **WHEN** the user plays "Rocky 3" and the library has "Rocky IV" but not "Rocky III"
- **THEN** no movie starts

### Requirement: Never guess between movies
The app SHALL NOT start a movie when the title fits several movies about equally well or resembles a movie only vaguely. The error SHALL name the closest titles.

#### Scenario: Same title twice
- **WHEN** the user plays "Dune" and the library has the versions from 1984 and 2021
- **THEN** no movie starts and the error names both with their years

#### Scenario: Year settles it
- **WHEN** the user plays "Dune (2021)"
- **THEN** the version from 2021 starts

### Requirement: Use the current library
The app SHALL check Kodi's current library before reporting that a title is missing, and SHALL report an empty library as empty.

#### Scenario: Movie was just added
- **WHEN** a movie is added to Kodi and then played by title
- **THEN** it starts, even if the movie list was read before it was added

#### Scenario: Empty library
- **WHEN** a movie is played by title and the library has no movies
- **THEN** the error says that the library has no movies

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

### Requirement: Show a movie's page
The app SHALL offer a flow action that takes a title as text and opens that movie's information page in Kodi.

#### Scenario: Page is opened
- **WHEN** the action runs with "Amelie", the library has "Amélie" and nothing is playing
- **THEN** the page of "Amélie" is shown on the TV, and the movie does not start

#### Scenario: Something is playing
- **WHEN** something is playing
- **THEN** the action fails and says so, and playback is not covered

#### Scenario: Unclear title
- **WHEN** the title fits several movies about equally well
- **THEN** no page is opened and the error names them

#### Scenario: Page does not open
- **WHEN** Kodi does not open the page
- **THEN** the action fails and says so
