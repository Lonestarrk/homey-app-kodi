# Spec Delta

## ADDED Requirements

### Requirement: Use an existing Swedish subtitle first
The action for Swedish subtitles SHALL turn on a Swedish subtitle that what is playing already has, in the file or beside it, and SHALL search only when there is none. Forced subtitles, which cover only some lines, do not count.

#### Scenario: The file has a Swedish subtitle
- **WHEN** the movie has a Swedish subtitle that is off and the action runs
- **THEN** it is turned on and no search is made

#### Scenario: Only a forced Swedish subtitle
- **WHEN** the only Swedish subtitle is a forced one
- **THEN** a full subtitle is searched for

#### Scenario: Several Swedish subtitles
- **WHEN** there is both an ordinary one and one for the hard of hearing
- **THEN** the ordinary one is used
