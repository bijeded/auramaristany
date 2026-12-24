# progress-photo-viewing Specification

## Purpose

How a client's progress photos load in her portal and in the admin client detail: which photos are listed, when each one downloads, and what happens once the private links to them expire.

## Requirements

### Requirement: Every available photo is listed
The Fotos tab in the portal and the photos tab in the admin client detail SHALL list all of the client's progress photos, most recent first. A photo whose file cannot be opened SHALL be left out without affecting the others.

#### Scenario: Client with many photos
- **WHEN** a client with 250 photos opens Fotos
- **THEN** all 250 are listed, most recent first

#### Scenario: One file is missing from storage
- **WHEN** one of a client's photos has a record but no file
- **THEN** the other photos are listed
- **AND** no error is shown

#### Scenario: Client without photos
- **WHEN** a client who has no photos opens Fotos
- **THEN** she sees the message inviting her to upload the first one

### Requirement: Photos download as they come into view
A photo grid SHALL download the photos on or near the visible part of the screen first, and the rest as the person scrolls to them. The grid SHALL keep its size and layout while photos download.

#### Scenario: Opening a long grid
- **WHEN** a client with 250 photos opens Fotos and does not scroll
- **THEN** photos far below the visible part of the grid are not downloaded

#### Scenario: Scrolling
- **WHEN** she scrolls down the grid
- **THEN** the photos appear in their places without moving the ones around them

### Requirement: Photos still open after their links expire
When a photo fails to load because the page's photo links have expired, the page SHALL obtain new links and show the photo without the person reloading. It SHALL do so in the grid and in the full-size view.

#### Scenario: Scrolling after a long pause
- **WHEN** a client leaves Fotos open for more than 10 minutes and then scrolls to a photo that had not loaded
- **THEN** the photo appears

#### Scenario: Moving through full-size photos after a long pause
- **WHEN** Aura has a client's photo open at full size for more than 10 minutes, closes it, and opens one that had not loaded
- **THEN** the photo appears

#### Scenario: A photo that fails for another reason
- **WHEN** a photo fails to load while its link is still valid
- **THEN** the page does not request new links
