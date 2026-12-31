# Spec Delta

## ADDED Requirements

### Requirement: Only report a start that worked
The action SHALL succeed only if Kodi is in front on the device afterwards.

#### Scenario: Android does not start Kodi
- **WHEN** Android accepts the command but Kodi does not come to the front
- **THEN** a second way to start it is tried, and if that does not work either the action fails and shows what Android answered
