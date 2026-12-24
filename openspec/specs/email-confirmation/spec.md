# email-confirmation Specification

## Purpose

Lets a person who just registered confirm their account from the link sent to their email, whatever browser or device they open it on, and continue to where they were going.

## Requirements

### Requirement: The confirmation link works in any browser
A valid confirmation link SHALL let the person confirm their account in any supported browser or device, including one that was not used to register. Confirming SHALL sign that browser in to the link's account.

#### Scenario: Registered on a computer, opened on a phone
- **WHEN** a person registers on a computer, opens the link on their phone and presses "Confirmar mi cuenta"
- **THEN** the account is confirmed and the phone is signed in to it

#### Scenario: Another account is signed in on that browser
- **WHEN** a valid link is confirmed in a browser where another account is signed in
- **THEN** the browser ends up signed in to the link's account

### Requirement: Opening the link does not use it up
A confirmation link SHALL be used up only when the person presses the button, not when the link is opened.

#### Scenario: Link opened by an email scanner
- **WHEN** an automated scanner opens the link before the person does
- **THEN** the person can still confirm their account with that link

#### Scenario: Page reloaded before confirming
- **WHEN** the person opens the link, reloads the page and then presses the button
- **THEN** the account is confirmed

### Requirement: Confirmation continues where the person was going
After confirming, the person SHALL be taken to the destination they registered with, when it is a path on this site, and otherwise to the home that matches their account.

#### Scenario: Registered from a checkout
- **WHEN** a person registers from a program's checkout and confirms on another device
- **THEN** they land on that checkout, already signed in

#### Scenario: Destination on another site
- **WHEN** the link carries a destination that leads to another site
- **THEN** it is ignored and they stay on this site

#### Scenario: No destination
- **WHEN** a person registers without a destination and confirms
- **THEN** they land on the same screen as after signing in

### Requirement: An unusable link is explained
When a confirmation link is expired, already used or incomplete, the screen SHALL say in Spanish that it no longer works and that the account may already be confirmed. It SHALL offer to sign in, keeping the destination, and to send another link.

#### Scenario: Link already used
- **WHEN** a person presses the button of a link that was already used
- **THEN** the screen says the link no longer works, and offers to sign in or get another

#### Scenario: No link data
- **WHEN** a person opens the confirmation address directly
- **THEN** the same message and options appear instead of the button

#### Scenario: Earlier email opened in another browser
- **WHEN** a person opens a link from an email sent before this change in a browser that was not used to register
- **THEN** the same message appears, and signing in takes them to their destination

### Requirement: A temporary failure does not discard the link
When confirming fails for a reason other than the link itself, such as no connection, the screen SHALL ask the person to try again and keep the button. It SHALL NOT say that the link no longer works.

#### Scenario: No connection
- **WHEN** a person presses the button without a connection, and presses it again once connected
- **THEN** the first attempt shows a message to try again, and the second confirms the account

### Requirement: A person can get another confirmation link
From the message about an unusable link, a person SHALL be able to enter their email and receive a new confirmation link that keeps their destination. The answer SHALL NOT say whether an account exists for that email or is already confirmed.

#### Scenario: New link requested
- **WHEN** a person with an unconfirmed account requests another link and confirms with it
- **THEN** the account is confirmed and they land on their original destination

#### Scenario: Email without an account
- **WHEN** someone requests a link for an email that has no account, or whose account is already confirmed
- **THEN** the screen shows the same answer as for an unconfirmed account

#### Scenario: Request fails
- **WHEN** the request is rejected, for example because another link was requested moments before
- **THEN** a message in Spanish asks them to wait a minute and try again, with no text from the provider
- **AND** they can submit again from the same screen
