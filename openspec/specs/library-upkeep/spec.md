# library-upkeep Specification

## Purpose

Keeps the Kodi library correct and up to date from Homey.

## Requirements

### Requirement: Mark a movie
The app SHALL offer a flow action that marks a movie, with all its copies, as watched or unwatched, given its title.

#### Scenario: Unwatched movie
- **WHEN** an unwatched movie with two copies is marked as watched
- **THEN** both copies are marked

#### Scenario: Already watched
- **WHEN** a movie watched 5 times is marked as watched
- **THEN** it still counts as watched 5 times

#### Scenario: Unclear title
- **WHEN** the title fits several movies about equally well
- **THEN** none is marked and the error names them

### Requirement: Update and clean the library
The app SHALL offer flow actions that make Kodi look for new files, and remove entries whose files are gone.

#### Scenario: Update
- **WHEN** the update action runs
- **THEN** Kodi looks for new files in the background

#### Scenario: Clean
- **WHEN** the clean action runs
- **THEN** Kodi removes entries whose files are gone
