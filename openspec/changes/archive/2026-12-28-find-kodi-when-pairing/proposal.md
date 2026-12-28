# Proposal

## Why

On the first run on a real Homey, the owner could not connect. The Connect button did nothing, because the page waited for a function call that Homey only makes on settings pages. The address field was empty, but its example address looked like a filled-in one, and the app does not look for Kodi although Kodi announces itself on the network.

## What Changes

- The Connect button works.
- The pairing page finds Kodi on the network and fills in its address and port.
- The example address is removed, so an empty field looks empty.
- A wrong address gives an error that says so.

## Capabilities

### New Capabilities
- `pairing`: adding a Kodi to Homey

### Modified Capabilities

None.

## Impact

- The pairing page and driver, and a discovery strategy in the manifest. Devices that are already added are not affected.
