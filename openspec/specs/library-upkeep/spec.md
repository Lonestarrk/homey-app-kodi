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

### Requirement: Update one folder
The app SHALL offer a flow action that makes Kodi look for new files in one folder, picked by browsing Kodi's video sources.

#### Scenario: Browse
- **WHEN** the user types the name of a source and a slash
- **THEN** the folders in it are suggested, and so on for each level

#### Scenario: In the background
- **WHEN** the action runs in the background
- **THEN** Kodi looks for new files in that folder only

#### Scenario: Excluded folder
- **WHEN** the action runs on the TV for a folder that is excluded from library updates
- **THEN** the folder is selected on the screen and updated anyway

#### Scenario: Something is playing
- **WHEN** the action runs on the TV while something is playing
- **THEN** nothing is updated and the action fails

#### Scenario: Folder that cannot be reached
- **WHEN** the folder is gone or its disk or server is off
- **THEN** nothing is updated and the action fails

### Requirement: Do not interrupt an update
The app SHALL NOT start an update while Kodi is already updating the library, because Kodi would stop that update.

#### Scenario: Already updating
- **WHEN** an update action runs while Kodi is updating
- **THEN** the running update goes on and the action fails

### Requirement: Tell whether a folder update started
The action that updates one folder SHALL check that Kodi started the update, and give the result as a tag.

#### Scenario: Started
- **WHEN** Kodi starts the update, even if it is over at once
- **THEN** the tag says that Kodi started to look for new files

#### Scenario: Did not start
- **WHEN** Kodi would have told the app about it, and no update starts
- **THEN** the action fails and says so

#### Scenario: Not possible to tell
- **WHEN** Kodi does not send its events to the app, and no update is seen
- **THEN** the action does not fail, and the tag says that it could not be checked and why
