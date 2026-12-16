# password-reset Specification

## Purpose

Lets a person who forgot their password regain access to their account through a link sent to their email, whatever browser or device they open it on.

## Requirements

### Requirement: A person can request a reset link
The sign-in screen SHALL lead to a screen where a person enters their email to receive a reset link. The confirmation SHALL NOT say whether an account exists for that email.

#### Scenario: Link requested
- **WHEN** a person submits an email and the request is accepted
- **THEN** the screen says that, if an account exists with that email, instructions will arrive

#### Scenario: Request fails
- **WHEN** the request is rejected, for example because another link was requested moments before
- **THEN** a message in Spanish asks them to wait a minute and try again, with no text from the provider
- **AND** they can submit again from the same screen

### Requirement: The reset link works in any browser
A valid reset link SHALL let the person choose a new password in any supported browser or device, including one that did not request the link.

#### Scenario: Opened in another browser
- **WHEN** a person requests the link in Safari and opens it in their mail app's built-in browser
- **THEN** the new-password screen appears and accepts a new password

#### Scenario: Another account is signed in on that browser
- **WHEN** a valid link for one account is used in a browser where another account is signed in
- **THEN** only the password of the link's account changes
- **AND** the browser ends up signed in to the link's account

### Requirement: Opening the link does not use it up
A reset link SHALL be used up only when the person submits a valid new password, not when the link is opened.

#### Scenario: Link opened by an email scanner
- **WHEN** an automated scanner opens the link before the person does
- **THEN** the person can still set their password with that link

#### Scenario: Page reloaded before submitting
- **WHEN** the person opens the link, reloads the page, and then submits a new password
- **THEN** the password changes

### Requirement: The new password meets the registration rule
The new-password screen SHALL apply the same rule as registration: at least 8 characters, entered twice and equal. A password that breaks the rule SHALL NOT use up the link.

#### Scenario: Passwords differ
- **WHEN** the two fields do not match
- **THEN** the screen says the passwords do not match, and the link remains valid

#### Scenario: Password too short
- **WHEN** the password has fewer than 8 characters
- **THEN** the screen says it needs at least 8, and the link remains valid

### Requirement: A rejected password can be corrected
When the account service accepts the link but rejects the password, the person SHALL be able to try another password on the same screen without requesting a new link.

#### Scenario: Same password as before
- **WHEN** the person submits the password they already had
- **THEN** the screen asks for a different one
- **AND** submitting a different password succeeds

#### Scenario: Someone else signs in between attempts
- **WHEN** the first password is rejected, another account signs in from another tab, and the person submits again
- **THEN** only the password of the link's account changes

### Requirement: An unusable link is explained
When a link is expired, already used or incomplete, the screen SHALL say so in Spanish and offer to request a new one. It SHALL NOT change any password, including that of an account already signed in on that browser.

#### Scenario: Expired or used link
- **WHEN** a person submits a new password from a link that expired or was already used
- **THEN** the screen says the link is no longer valid and offers a button to request another

#### Scenario: No link data
- **WHEN** a person opens the new-password address directly
- **THEN** the same message and button appear instead of the form

#### Scenario: Unusable link with another account signed in
- **WHEN** an expired link is submitted in a browser where an account is signed in
- **THEN** that account's password does not change

### Requirement: The person enters the app after the change
After setting a new password, the person SHALL be signed in and taken to the home that matches their account.

#### Scenario: Active client
- **WHEN** a client with an active subscription sets a new password
- **THEN** they land on Hoy, and the old password no longer works

#### Scenario: Admin
- **WHEN** an admin sets a new password
- **THEN** they land on the admin dashboard
