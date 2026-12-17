# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
