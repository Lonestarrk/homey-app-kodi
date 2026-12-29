# playlists Specification

## Purpose

Lets a flow save chosen episodes of a series under a name, and play them with the place remembered.

## Requirements

### Requirement: Save playlists
The app SHALL offer a flow action that saves chosen episodes of a series, in the order given, as a playlist with a name. Several playlists can be saved.

#### Scenario: Some episodes are missing
- **WHEN** a playlist is saved and some of its episodes are not in the library
- **THEN** it is saved and the action returns which are missing

#### Scenario: Same name
- **WHEN** a playlist is saved with the name of an existing one
- **THEN** it replaces that one, and keeps the place if that episode is still in it

### Requirement: Play a playlist
The app SHALL offer a flow action that plays a playlist, from where it was left or from the beginning.

#### Scenario: Continue
- **WHEN** a playlist was stopped in the middle of an episode and is played again
- **THEN** that episode goes on from the same time, followed by the rest of the playlist

#### Scenario: First time
- **WHEN** a playlist that was never played is started
- **THEN** it starts after the last watched episode in it, or with the first if all are watched

#### Scenario: Finished
- **WHEN** the last episode was played to the end and the playlist is played again
- **THEN** it starts from the beginning

### Requirement: List and delete playlists
The app SHALL offer flow actions that return all playlists with their episodes and place, and that delete one.

#### Scenario: List
- **WHEN** two playlists are saved and the list action runs
- **THEN** it returns one line for each
