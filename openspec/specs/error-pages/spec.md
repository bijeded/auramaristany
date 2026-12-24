# error-pages Specification

## Purpose

Defines what a person sees when an address doesn't exist or a page fails, so that nobody is left on an English, unbranded page with no way back.

## Requirements

### Requirement: An unknown address shows a page of ours
An address that doesn't exist SHALL show a page with Aura's design, in Spanish, that says the page was not found and offers a way back. The response SHALL have status 404.

#### Scenario: Misspelled address
- **WHEN** a person opens an address that doesn't exist, such as `/progrma`
- **THEN** they see "No encontramos esta página" and a button to go back, and the status is 404

#### Scenario: Going back
- **WHEN** a person presses the button to go back
- **THEN** a client or an admin who is signed in lands on their own home, and anyone else on the sign-in screen

### Requirement: An unavailable program is explained
The checkout address of a program that doesn't exist or is closed for sale SHALL say that the program is not available and link to Aura's website. The response SHALL have status 404. The page SHALL NOT reveal whether the program exists.

#### Scenario: Program closed for sale
- **WHEN** a person opens the checkout of a program that is closed for sale
- **THEN** they see "Este programa no está disponible" and a button to Aura's website

#### Scenario: Misspelled checkout address
- **WHEN** a person opens a checkout address that matches no program
- **THEN** they see the same page

### Requirement: A failed checkout read is not an unavailable program
When the program cannot be read, the checkout SHALL show the error page and SHALL NOT say that the program is not available.

#### Scenario: Database fails while the checkout loads
- **WHEN** a person opens the checkout of a program on sale and reading it fails
- **THEN** they see the error page with a button to try again
- **AND** once the database works, trying again shows the program

### Requirement: Missing items keep the menu
Inside the portal and the admin, a page for an item that doesn't exist SHALL show the not-found notice without removing the menu.

#### Scenario: Message that no longer exists
- **WHEN** a client opens a link to a message that no longer exists
- **THEN** they see the notice and the portal's menu

#### Scenario: Deleted client
- **WHEN** an admin opens the page of a client that was deleted
- **THEN** they see the notice and the admin's menu

### Requirement: A failed page offers another try
When a page fails, the person SHALL see a page with Aura's design, in Spanish, with a button to try again and another to go back. Inside the portal and the admin, the menu SHALL remain.

#### Scenario: Temporary failure
- **WHEN** a page fails once and the person presses "Intentar de nuevo"
- **THEN** the page is requested again and appears normally

#### Scenario: Failure inside the portal
- **WHEN** a portal page fails
- **THEN** the client sees the notice and can use the menu to open another page

#### Scenario: The whole app fails
- **WHEN** the failure is in the part shared by every page
- **THEN** a page with the same look and the same two buttons appears

### Requirement: Internal error details are never shown
Error pages SHALL NOT show the text of the error, its code or any other internal detail.

#### Scenario: Error with internal text
- **WHEN** a page fails with an error whose text names a table or a service
- **THEN** that text appears nowhere on the page
