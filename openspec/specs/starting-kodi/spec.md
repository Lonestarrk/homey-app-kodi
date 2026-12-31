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
