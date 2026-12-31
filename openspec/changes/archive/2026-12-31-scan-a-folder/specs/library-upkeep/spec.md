# Spec Delta

## ADDED Requirements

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
