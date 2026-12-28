# Design

## Context

See proposal.md for motivation. Kodi announces its web server over mDNS as `_xbmc-jsonrpc-h._tcp`, if "Announce services to other systems" is on.

## Goals / Non-Goals

**Goals:**
- Typing the address is a fallback, not the normal way.

**Non-Goals:**
- Following a Kodi that changes address after it was added. The address can be changed in the device settings.

## Decisions

- **The discovery strategy is not linked to the driver.** A link makes Homey manage whether devices are available, which would need another device id than the one that existing devices have.
- **The page asks again for up to 10 seconds**, since Homey may not have found Kodi when the page opens.

## Risks / Trade-offs

- [Announcing can be turned off in Kodi, or blocked between networks] → The address can still be typed.
- [mDNS is only tested with made-up results] → The owner tries it on the real network.
