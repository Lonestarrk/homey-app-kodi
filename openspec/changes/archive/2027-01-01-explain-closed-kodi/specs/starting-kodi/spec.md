## ADDED Requirements

### Requirement: Say how to start a closed Kodi
The cards and controls of the Kodi device SHALL fail with a message that Kodi is probably closed and that names the action that starts it, when nothing answers at Kodi's address. They SHALL NOT start Kodi themselves.

#### Scenario: A movie is played while Kodi is closed
- **WHEN** an action of the device runs and Kodi does not answer
- **THEN** it fails and says that Kodi is probably closed, and which card starts it

#### Scenario: Kodi was just started
- **WHEN** an action runs and Kodi has begun to answer since the device last asked
- **THEN** the action runs as usual

#### Scenario: The device while Kodi is closed
- **WHEN** Kodi does not answer
- **THEN** the device stays available and shows a warning, until Kodi answers again

#### Scenario: Kodi answers with an error
- **WHEN** Kodi rejects the username or password
- **THEN** the device is unavailable and shows that error
