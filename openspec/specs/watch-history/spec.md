# watch-history Specification

## Purpose

Tells the user what they have watched in Kodi and how many times, based on the play counts in Kodi's own library.

## Requirements

### Requirement: List favorite movies
The app SHALL offer a flow action that returns the 20 most watched movies, most watched first, both as titles only and with the number of times each has been watched. Movies watched equally often SHALL be ordered by when they were last watched, latest first.

#### Scenario: Movies have been watched
- **WHEN** "Alien" has been watched 5 times and "Heat" once, and the action runs
- **THEN** it lists "Alien" with 5 times before "Heat" with 1 time

#### Scenario: More than 20 watched
- **WHEN** 25 movies have been watched
- **THEN** it lists the 20 most watched

#### Scenario: Nothing has been watched
- **WHEN** no movie in the library has been watched
- **THEN** the action fails and says so

### Requirement: Count the latest viewing
The list SHALL use Kodi's current play counts when the action runs.

#### Scenario: Movie was just finished
- **WHEN** Kodi has counted a new viewing and the action runs right after
- **THEN** the new viewing is included

### Requirement: Show favorites in the timeline
The favorites action SHALL let the user choose to put the list in Homey's timeline.

#### Scenario: Shown in the timeline
- **WHEN** the action runs with the option on
- **THEN** Homey's timeline shows the movies and how many times each has been watched
