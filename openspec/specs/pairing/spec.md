# pairing Specification

## Purpose

Lets the user add a Kodi on the local network to Homey, with as little typing as possible, and explains what is wrong when it does not work.

## Requirements

### Requirement: Find Kodi on the network
The pairing page SHALL look for Kodi on the local network and fill in the address and port it finds. The user SHALL be able to change them.

#### Scenario: One Kodi is found
- **WHEN** the page opens and one Kodi announces itself
- **THEN** its address and port are filled in, and only the username and password remain

#### Scenario: Several are found
- **WHEN** more than one Kodi announces itself
- **THEN** the user can choose between them by name

#### Scenario: None is found
- **WHEN** no Kodi announces itself
- **THEN** the address field is empty, without an example that looks like an address, and the page asks the user to enter it

#### Scenario: User has started typing
- **WHEN** a Kodi is found after the user has typed an address
- **THEN** the typed address is kept

### Requirement: Explain failed connections
The app SHALL check the connection before adding the device, and SHALL tell a wrong address, a refused connection and a wrong password apart.

#### Scenario: Nothing at the address
- **WHEN** no device answers at the address
- **THEN** the error names the address and asks the user to check it

#### Scenario: Wrong password
- **WHEN** Kodi rejects the username or password
- **THEN** the error says so
