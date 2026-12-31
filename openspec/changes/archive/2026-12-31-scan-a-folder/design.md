# Design

## Context

Read in the source of Kodi 20.5 and 21.2: `VideoLibrary.Scan` takes a folder, but always skips folders that are excluded from library updates. Only the scan from Kodi's own menu includes them, and over JSON-RPC that is only reachable as the action `scanitem`, for the item that is selected on the screen.

## Goals / Non-Goals

**Non-Goals:**
- Telling which folders are excluded, or whether a folder has a content type. Kodi does not say.
- Adding sources to Kodi.

## Decisions

- **The user chooses how to update**: in the background, or on the TV for excluded folders. Kodi gives the same answer whether it skipped the folder or not, so the app cannot choose.
- **Opening the folder and going up selects it** in every view and skin, unlike counting key presses.
- **The selected path is checked before the scan starts**, so another folder is never updated by mistake.
- **The card keeps the names on the way to the folder, not its address**, and looks them up when it runs. That also shows that the folder can be reached.

## Risks / Trade-offs

- [The screen is used for a few seconds] → Nothing is done while something is playing, and the card says so.
- [Only tested against a fake Kodi] → The app stops with an error if Kodi does not show the folder.
