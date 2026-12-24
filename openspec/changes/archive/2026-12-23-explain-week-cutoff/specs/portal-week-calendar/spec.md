# Spec Delta

## ADDED Requirements

### Requirement: Note when the list stops at the renewal date
When the end of the subscription's period leaves the calendar with fewer than 8 days, and the subscription is not ending, the calendar SHALL show below the list the note "Tu próxima semana se activa con tu renovación." The note SHALL be plain text, with no link and no payment information. When all 8 days are shown, no note SHALL appear.

#### Scenario: List cut by the renewal
- **WHEN** a client whose subscription will renew opens the calendar 3 days before `current_period_end`
- **THEN** 3 days are listed and the renewal note appears below them

#### Scenario: Full list
- **WHEN** `current_period_end` is 8 or more days away
- **THEN** 8 days are listed and no note appears

#### Scenario: First day the list is cut
- **WHEN** `current_period_end` is exactly 7 days away
- **THEN** 7 days are listed and the renewal note appears

#### Scenario: Renewal day before the renewal goes through
- **WHEN** a client opens the calendar on the date of `current_period_end`, before the subscription has renewed
- **THEN** only today is listed and the renewal note appears

#### Scenario: No published month
- **WHEN** the calendar has no content month to show and displays "Tu nueva serie se activa con tu próximo pago"
- **THEN** no note is added to that message

### Requirement: Note when the subscription is ending
When the list is cut short and the subscription will not renew, the calendar SHALL show the date the period ends instead of the renewal note, as a Mexico City calendar date with its year. A cancelled subscription in its paid period SHALL read "Tu acceso termina el <fecha>." The last paid month of a finished program SHALL read "Tu último mes termina el <fecha>." A finished program carries a scheduled cancellation too, and SHALL read as finished.

#### Scenario: Cancelled client in her last days
- **WHEN** a client who cancelled opens the calendar 4 days before her access ends on 28 December 2026
- **THEN** 4 days are listed, followed by "Tu acceso termina el 28 de diciembre de 2026.", and nothing mentions a renewal

#### Scenario: Client finishing her program
- **WHEN** a client in the last paid month of a six-month program opens the calendar 5 days before it ends on 4 January 2027
- **THEN** 5 days are listed, followed by "Tu último mes termina el 4 de enero de 2027."

#### Scenario: Ending, but not this week
- **WHEN** a client who cancelled opens the calendar 8 or more days before her access ends
- **THEN** 8 days are listed and no note appears

#### Scenario: Period that ends in the evening
- **WHEN** the period ends on 28 December at 19:00 Mexico City time, which is already 29 December in UTC
- **THEN** the note says 28 December
