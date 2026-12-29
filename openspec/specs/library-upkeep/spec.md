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

### Requirement: Set the watch count
The app SHALL offer a flow action that sets how many times a movie, with all its copies, has been watched, given its title.

#### Scenario: Corrected count
- **WHEN** a movie watched once is set to 4
- **THEN** Kodi counts it as watched 4 times

#### Scenario: Not a whole number
- **WHEN** the number is negative or not whole
- **THEN** nothing is changed and the action fails

### Requirement: Back up the watch counts
The app SHALL offer a flow action that saves the watch count of every watched movie on the Homey, and keeps the higher count when one is already saved.

#### Scenario: Counts lost before the backup
- **WHEN** a movie saved with 5 viewings has 1 in Kodi, and a new backup is made
- **THEN** the backup still has 5

#### Scenario: Count changed with a card
- **WHEN** a saved movie is set to a lower count with a card
- **THEN** the backup gets the lower count

### Requirement: Restore the watch counts
The app SHALL offer a flow action that raises the counts that are lower in Kodi than in the backup, and never lowers any.

#### Scenario: Moved movie
- **WHEN** a movie has a new id and no viewings after it was moved
- **THEN** it gets its count back

#### Scenario: Not enough time
- **WHEN** there are more movies than the action has time for
- **THEN** it says how many are left, and continues when it runs again
