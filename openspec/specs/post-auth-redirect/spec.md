# post-auth-redirect Specification

## Purpose

Defines where a person may be sent after signing in, registering or confirming their email, so that a link to Aura's own screens can never end on another site.

## Requirements

### Requirement: A requested destination stays on this site
After sign-in or email confirmation, the app SHALL follow a requested destination only when it resolves to a path on this site. Any other destination SHALL be ignored and replaced by the default, Hoy.

#### Scenario: Destination on this site
- **WHEN** a person signs in with a requested destination of `/checkout/strong-fit?x=1#plan`
- **THEN** they land on that exact address

#### Scenario: Address of another site
- **WHEN** the requested destination is `https://other-site.com` or `//other-site.com`
- **THEN** they land on Hoy

#### Scenario: Disguised address of another site
- **WHEN** the requested destination becomes another site only once a browser reads it, such as `/\other-site.com`, `/..//other-site.com`, or one with a tab between the slashes
- **THEN** they land on Hoy

#### Scenario: No destination
- **WHEN** no destination was requested
- **THEN** they land on Hoy

### Requirement: Registration carries only a safe destination
Registration SHALL carry a requested destination into the confirmation email and the link back to sign-in only when it is a path on this site.

#### Scenario: Registration from checkout
- **WHEN** a person registers from a program's checkout
- **THEN** the confirmation link and the sign-in link both keep that checkout as the destination

#### Scenario: Registration with another site's address
- **WHEN** a person registers with a requested destination of `//other-site.com`
- **THEN** neither link carries a destination
