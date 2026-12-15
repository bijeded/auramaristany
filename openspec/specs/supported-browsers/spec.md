# supported-browsers Specification

## Purpose
Records the oldest browsers on which clients and Aura can use the app, so that raising the minimum is a deliberate decision and not a side effect of an upgrade.

## Requirements

### Requirement: The app works on the minimum supported browsers

The client portal, the admin panel, and the sign-in and checkout screens SHALL load and respond to input on Safari 16.4 or later on macOS and iOS, and on Chrome, Edge and Firefox 111 or later. Older browsers are not supported.

#### Scenario: Client signs in on a supported iPhone
- **WHEN** a client with an active subscription signs in from Safari on an iPhone with iOS 16.4 or later
- **THEN** today's workout loads, and the notes and exercise fields accept input

#### Scenario: Aura uses the admin panel on a supported desktop browser
- **WHEN** an admin opens the content editor in Chrome 111 or later
- **THEN** the editor loads the saved blocks, and its formatting controls respond
