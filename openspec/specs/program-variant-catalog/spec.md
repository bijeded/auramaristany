# program-variant-catalog Specification

## Purpose

Defines the public name and the checkout address of each program variant, so that clients, Aura and Stripe all see the same name for the same plan.

## Requirements

### Requirement: CuarentaMás variants are named by modality and level
The six CuarentaMás variants SHALL be named "CuarentaMás Esencial Principiante", "CuarentaMás Integral Principiante", "CuarentaMás Esencial Intermedio", "CuarentaMás Integral Intermedio", "CuarentaMás Esencial Avanzado" and "CuarentaMás Integral Avanzado". No client or admin screen SHALL show "Poco Tiempo" or "Tiempo Suficiente" as part of a variant's name.

#### Scenario: Client sees the new name
- **WHEN** a client subscribed to the variant formerly called "CuarentaMás Principiante Poco Tiempo" opens their subscription in Perfil
- **THEN** it reads "CuarentaMás Esencial Principiante"

#### Scenario: Aura sees every variant on the content screen
- **WHEN** Aura opens the CuarentaMás content screen
- **THEN** each of the six variants appears under its name, including one that is closed for sale

#### Scenario: Aura sees the new names
- **WHEN** Aura opens the clients list, finances or the message recipients
- **THEN** each CuarentaMás variant that has clients appears under its new name

#### Scenario: Month titles carry the new name
- **WHEN** Aura opens the months of a CuarentaMás variant
- **THEN** a month formerly titled "Mes 1 · CuarentaMás Avanzado Tiempo Suficiente" reads "Mes 1 · CuarentaMás Integral Avanzado"

#### Scenario: A subscription is not affected by the rename
- **WHEN** a client was subscribed before the rename
- **THEN** their plan, price, level, month and content are the same as before

### Requirement: Each variant has a checkout address that matches its name
Each CuarentaMás variant SHALL be sold at `/checkout/cuarenta-mas-<modality>-<level>`, using the modality and level in its name. An address that matches no variant SHALL show the not-found page.

#### Scenario: Opening a new address
- **WHEN** a person opens `/checkout/cuarenta-mas-integral-avanzado`
- **THEN** the page offers "CuarentaMás Integral Avanzado" at its current price

#### Scenario: Opening a retired address
- **WHEN** a person opens `/checkout/cuarenta-mas-avanzado-suf`
- **THEN** they see the not-found page

#### Scenario: Cancelling the payment
- **WHEN** a person starts a payment from a new address and goes back from Stripe without paying
- **THEN** they return to that same address

### Requirement: Stripe shows the same variant name
The product a person sees on Stripe's payment page SHALL have the same name as the variant in the app.

#### Scenario: Paying for a renamed variant
- **WHEN** a person continues to payment from `/checkout/cuarenta-mas-esencial-intermedio`
- **THEN** Stripe's page shows "CuarentaMás Esencial Intermedio"

### Requirement: A variant closed for sale cannot be bought
A variant SHALL be either open or closed for sale. While it is closed, its checkout address SHALL show the not-found page and no payment for it SHALL start.

#### Scenario: Opening the address of a closed variant
- **WHEN** a person opens `/checkout/cuarenta-mas-esencial-avanzado` while that variant is closed
- **THEN** they see the not-found page

#### Scenario: Asking to pay for a closed variant directly
- **WHEN** a signed-in person sends a payment request for a closed variant without going through its page
- **THEN** the request is refused and no Stripe payment page is created

#### Scenario: Opening a variant for sale
- **WHEN** CuarentaMás Esencial Avanzado is opened for sale and a person opens its address
- **THEN** the page offers "CuarentaMás Esencial Avanzado" at $999 MXN per month

### Requirement: A variant closed for sale keeps working for Aura and its clients
Closing a variant SHALL only stop new purchases. Aura SHALL be able to edit and publish its content, and clients already subscribed to it SHALL keep their access.

#### Scenario: Preparing content before opening
- **WHEN** Aura opens a month of a closed variant
- **THEN** they can add, edit and publish its days as in any other variant

#### Scenario: A client on a variant that is later closed
- **WHEN** a variant with subscribed clients is closed for sale
- **THEN** those clients keep seeing their plan and their content
