# portal-cardio-calculator Specification

## Purpose

Gives a client the heart-rate range of the cardio zone her plan prescribes, calculated from her age, so she can check it on her watch while she trains without needing to know the formula.

## Requirements

### Requirement: A calculator shows the range of its zone

Each cardio calculator SHALL name its zone and, given the client's age, SHALL show the lower and upper limit in beats per minute as whole numbers, rounded to the nearest. The limits SHALL be 60% and 70% of 220 minus the age for Zona 2, and 70% and 80% for Zona 3. The formula SHALL NOT be shown.

#### Scenario: Zona 3 for a 50-year-old
- **WHEN** a client enters 50 in the Zona 3 calculator
- **THEN** she sees "119 – 136" with "pulsaciones por minuto"

#### Scenario: A limit that falls on a half
- **WHEN** a client enters 45 in the Zona 3 calculator
- **THEN** she sees "123 – 140"

#### Scenario: Zona 2 keeps its range
- **WHEN** a client enters 50 in the Zona 2 calculator
- **THEN** she sees "102 – 119"

#### Scenario: The bar marks the zone
- **WHEN** both calculators show a range
- **THEN** the marked part of the Zona 3 bar starts where the marked part of the Zona 2 bar ends

### Requirement: Only a plausible age gives a range

A calculator SHALL show a range only for an age from 18 to 110. With no age it SHALL show neither a range nor an error.

#### Scenario: Age out of range
- **WHEN** a client enters 12
- **THEN** she sees "Ingresa una edad adecuada." and no range

#### Scenario: Nothing entered yet
- **WHEN** a client opens a day with a calculator
- **THEN** she sees the empty age field, with no range and no error

### Requirement: Calculators on the same page are independent

Each calculator SHALL keep its own age, and its age field SHALL be identifiable as belonging to its zone by assistive technology. The age SHALL NOT be saved.

#### Scenario: A day with both zones
- **WHEN** a client enters her age in the Zona 2 calculator of a day that has both
- **THEN** the Zona 3 calculator stays empty until she enters it there

#### Scenario: Coming back later
- **WHEN** a client leaves the page after entering her age and returns
- **THEN** the field is empty

### Requirement: The age field is comfortable to tap

The age field of every calculator SHALL be at least 44px tall.

#### Scenario: On a phone
- **WHEN** a client opens a day with a calculator on a 375px wide screen
- **THEN** the age field is at least 44px tall and nothing overflows the screen

### Requirement: A calculator works wherever its block is shown

A calculator SHALL be usable on every portal page that shows the blocks of a day or a pilar: today's activity, a past day and a pilar.

#### Scenario: In a pilar
- **WHEN** a client opens a published pilar that has a Zona 3 calculator and enters her age
- **THEN** she sees her Zona 3 range
