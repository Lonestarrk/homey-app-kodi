# Spec Delta

## ADDED Requirements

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
