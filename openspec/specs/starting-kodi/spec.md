# starting-kodi Specification

## Purpose
Starting Kodi on the Android device it runs on, also when it is closed, so that one flow can go from a sleeping screen to a movie.

## Requirements

### Requirement: Start Kodi on Android
The app SHALL offer a flow action that wakes an Android device and starts Kodi on it, and that can run while Kodi is closed.

#### Scenario: Kodi is closed
- **WHEN** the action runs, Kodi is closed and Homey is approved on the device
- **THEN** the screen is woken and Kodi starts

#### Scenario: Kodi is already open
- **WHEN** the action runs and Kodi is in front
- **THEN** a screensaver is ended, and Kodi and what it plays are not disturbed

#### Scenario: Not approved yet
- **WHEN** the device has not approved Homey
- **THEN** it asks on the TV, the action says so, and Kodi starts if the person approves within a minute

#### Scenario: Device does not answer
- **WHEN** the device is off or network debugging is turned off
- **THEN** the action fails and says what to check

### Requirement: Only report a start that worked
The action SHALL succeed only if Kodi is in front on the device afterwards.

#### Scenario: Android does not start Kodi
- **WHEN** Android accepts the command but Kodi does not come to the front
- **THEN** a second way to start it is tried, and if that does not work either the action fails and shows what Android answered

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
