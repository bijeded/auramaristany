# Spec Delta

## ADDED Requirements

### Requirement: Aura can place a cardio calculator for either zone

The editor SHALL offer a Zona 2 and a Zona 3 cardio calculator as separate blocks, in days and in pilares. Neither SHALL ask Aura to configure anything, and each SHALL tell her which zone the client will see.

#### Scenario: Adding the Zona 3 calculator to a day
- **WHEN** Aura adds "Calculadora Cardio Zona 3" to a day, saves and reopens it
- **THEN** the block is there, in the position where she left it

#### Scenario: Adding the Zona 3 calculator to a pilar
- **WHEN** Aura adds "Calculadora Cardio Zona 3" to a pilar, saves and reopens it
- **THEN** the block is there, in the position where she left it

#### Scenario: Both zones in one day
- **WHEN** Aura places both calculators in the same day and saves
- **THEN** both are kept, in her order

#### Scenario: Copying a week
- **WHEN** Aura copies a week whose days have a Zona 3 calculator
- **THEN** the copied days have it too
