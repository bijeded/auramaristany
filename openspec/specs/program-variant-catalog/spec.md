# program-variant-catalog Specification

## Purpose

Defines the public name and the checkout address of each program variant, so that clients, Aura and Stripe all see the same name for the same plan.

## Requirements

### Requirement: CuarentaMás variants are named by modality and level
The five CuarentaMás variants SHALL be named "CuarentaMás Esencial Principiante", "CuarentaMás Integral Principiante", "CuarentaMás Esencial Intermedio", "CuarentaMás Integral Intermedio" and "CuarentaMás Integral Avanzado". No client or admin screen SHALL show "Poco Tiempo" or "Tiempo Suficiente" as part of a variant's name.

#### Scenario: Client sees the new name
- **WHEN** a client subscribed to the variant formerly called "CuarentaMás Principiante Poco Tiempo" opens their subscription in Perfil
- **THEN** it reads "CuarentaMás Esencial Principiante"

#### Scenario: Aura sees the new names
- **WHEN** Aura opens the clients list, finances, the message recipients or the CuarentaMás content screen
- **THEN** each of the five variants appears under its new name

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
