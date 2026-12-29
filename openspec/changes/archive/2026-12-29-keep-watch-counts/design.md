# Design

## Context

See proposal.md for motivation. A flow card has to finish within 10 seconds.

## Goals / Non-Goals

**Non-Goals:**
- Watch counts of episodes.
- Backups that run by themselves. A flow with a schedule does that.

## Decisions

- **The backup is in the device's store**, like the playlists. It is also a tag, so it can be saved elsewhere.
- **Movies are recognised by IMDb id, or else by title and year**, because a moved movie gets a new id in Kodi.
- **A backup keeps the higher count**, so one made after the counts were lost does not destroy the old one.
- **Restoring never lowers a count**, so viewings since the backup are not lost.
- **A count changed with a card is changed in the backup too**, or restoring would undo the correction.
- **Restoring stops after 6 seconds and says how many are left**, and goes on when it runs again.

## Risks / Trade-offs

- [A count lowered in Kodi itself comes back when restoring] → The guide says so.
- [Removing the device removes the backup] → The guide says so.
- [Only tested against a fake Kodi] → The owner tries the cards on the Homey.
