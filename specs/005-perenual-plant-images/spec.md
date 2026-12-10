# Feature Specification: Perenual Plant Images & Provider Links

**Feature Branch**: `005-perenual-plant-images`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "add images to plants from Perenual to the plants page and plant info page. also add link to the Perenual plant page"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Plant photos on the plants page (Priority: P1)

A plant owner opens the plants list and recognizes each plant by its photo: every
plant whose species has a confirmed Perenual match and cached provider content
shows the provider's image as a thumbnail on its card. Plants without a known
image (no match, no cached content, or the provider has no image) show a neutral
placeholder instead of a broken image, so the list remains scannable.

**Why this priority**: The plants page is the first place the owner sees their
collection; photos make it recognizable at a glance and deliver the core value of
the request on their own.

**Independent Test**: Seed plants with and without a confirmed Perenual match and
cached provider content, open the plants page, and confirm each card shows either
its image or the placeholder — never a broken image; verify the image alt text
names the plant.

**Acceptance Scenarios**:

1. **Given** a plant with a confirmed Perenual match and a cached image, **When** the plants page is opened, **Then** its card shows that image and the image's accessible name identifies the plant.
2. **Given** a plant with no confirmed match or no cached provider content, **When** the plants page is opened, **Then** its card shows a neutral placeholder and does not request any image.
3. **Given** a cached image URL that no longer resolves, **When** the plants page is opened, **Then** the card falls back to the placeholder without a broken-image icon.

---

### User Story 2 - Plant photo and credit on the plant info page (Priority: P1)

On a plant's info page, the leading card shows the plant's provider photo as a
hero image with the plant name as its accessible description. When the provider
supplied license information for that image, the page credits the provider and
shows the license name/link, so the owner can see the image provenance.

**Why this priority**: The info page is where the owner studies one plant; the
photo plus visible credit is the natural companion to the care content and keeps
image use honest.

**Independent Test**: Open a plant with a confirmed match, cached provider
content, and license metadata; confirm the hero image, alt text, and the
provider/license credit are visible. Open a plant without cached content and
confirm the placeholder with no credit line.

**Acceptance Scenarios**:

1. **Given** a matched plant with a cached image, **When** its info page is opened, **Then** the leading card shows the image with the plant name as its accessible description.
2. **Given** the cached image carries license metadata, **When** the info page is opened, **Then** a visible credit names the provider and shows the license (with its link when provided).
3. **Given** the cached image has no license metadata, **When** the info page is opened, **Then** the credit still names the provider and invents no license.
4. **Given** a plant without cached provider content, **When** the info page is opened, **Then** the placeholder is shown and no image request is made.

---

### User Story 3 - Link to the Perenual plant page (Priority: P2)

From the plant info page, the owner follows a clearly labeled link to the
plant's public page on the provider's website, in a new tab, to read more than
the app shows. The link exists only when the species has a confirmed Perenual
match, and it never carries the owner's credential.

**Why this priority**: The link adds a path to richer content but the page is
already complete without it; it builds on the confirmed match that Stories 1–2
also use.

**Independent Test**: Open a matched plant, activate the provider link, and
confirm it opens the correct public species page in a new tab without any
credential in its address; open an unmatched plant and confirm no such link.

**Acceptance Scenarios**:

1. **Given** a plant with a confirmed Perenual match, **When** the info page is opened, **Then** a visible link labeled as the provider's plant page is present and opens a new tab safely.
2. **Given** the same link, **When** its destination is inspected, **Then** it points at the public species page for that match and contains no credential or authenticated API address.
3. **Given** a plant without a confirmed match, **When** the info page is opened, **Then** no provider plant-page link is shown.

---

### Edge Cases

- The provider has no image for a matched species: placeholder on both pages; no credit line for a nonexistent image.
- Cached content is stale or its image URL was migrated/removed by the provider: the image load fails gracefully to the placeholder; a later explicit content refresh may restore it.
- The device is offline: the page and text render; a browser-cached image may appear, otherwise the placeholder; no new provider requests are initiated by the app.
- Enrichment was used earlier and is now disabled, or the credential was removed: previously cached content (including its image and link) stays visible with its original credit, consistent with the existing cached-content rule.
- The confirmed match changes or is cleared: an image cached under the old identity is never shown (existing identity-checked reads); the placeholder appears until new content is cached.
- Very long plant names or small screens: the image and credit do not overflow or overlap the schedule rows.
- Screen-reader use: decorative placeholders are announced as the plant (not as a generic icon), and the external link names its destination and new-tab behavior.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The plants page MUST show, per plant card, the image associated with that plant's confirmed Perenual match from its cached provider content, when one exists.
- **FR-002**: The plant info page MUST show the same associated image as a prominent image in the leading card.
- **FR-003**: When no associated image exists, both pages MUST show a neutral placeholder and MUST NOT render a broken image.
- **FR-004**: Every image MUST carry an accessible name identifying the plant; placeholders MUST also be identifiable to assistive technology.
- **FR-005**: When the cached image carries license metadata, the plant info page MUST show a visible credit naming the provider plus the license name and link; when license metadata is absent, it MUST credit the provider only and MUST NOT invent a license. The plants page MUST show at least a short provider credit beside any thumbnail image.
- **FR-006**: Images MUST be requested only from the provider-supplied public image address already stored with the cached content; the app MUST NOT proxy, re-host, or add a credential to image requests.
- **FR-007**: The plant info page MUST show a visible link to the plant's public provider page when (and only when) the species has a confirmed Perenual match; the link MUST open in a new tab with safe link behavior.
- **FR-008**: The provider link's destination MUST be the public species page corresponding to the confirmed external identity, MUST be composed without any credential, and MUST NOT be an authenticated API address.
- **FR-009**: Images and links MUST respect the existing identity rule: content stored for a previous external identity MUST NOT be shown for the current match.
- **FR-010**: Image failures MUST degrade to the placeholder; they MUST NOT break the page, surface raw errors, or leave an unlabelled gap.
- **FR-011**: The feature MUST add no new runtime dependency, no new color/palette values (both existing color schemes stay legible), and no storage schema migration; exported backups MUST remain unchanged (provider content stays out of backups).
- **FR-012**: All user-facing text (credits, link labels, image descriptions) MUST remain in English.
- **FR-013**: Existing plant-page and plants-page behavior (navigation, schedule, completion, corrections, enrichment states) MUST remain unchanged.

### Key Entities *(include if feature involves data)*

- **Plant**: the displayed item on the plants list and info page; optionally linked to a species with a confirmed external match.
- **Confirmed external match**: the persisted provider identity for a species (external species ID); it decides which cached content may be shown.
- **Cached provider content**: the stored species snapshot that may include an image (with license metadata) and is subject to existing cache and refresh rules.
- **Provider plant page**: the public web page for the confirmed external identity, used only as a destination link.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On the plants page, 100% of plants with a cached image render a photo; 100% without one render the placeholder, and no card renders a broken image.
- **SC-002**: On the plant info page, 100% of plants with a cached image show it with a credit naming the provider; license details appear whenever metadata exists; 100% of plants-page thumbnails carry a short provider credit.
- **SC-003**: 100% of matched plants expose a provider-page link that opens the correct public species page in a new tab; no unmatched plant shows the link.
- **SC-004**: No image request or link destination contains the owner's credential or an authenticated API address in any state.
- **SC-005**: Existing automated suites stay green and new tests cover image, placeholder, credit, link, identity, and offline behavior without behavior drift in existing flows.

## Assumptions

- The provider's v2 species-details response exposes a `default_image` object with several sized URLs and optional license fields; missing or malformed image data simply means "no image" and never invalidates the rest of the cached content.
- The public provider species page can be derived from the confirmed external species ID; it is a stable public URL and requires no credential.
- Image hosting is public (no signed URLs or headers); image loads are ordinary browser requests that may be served from the browser cache offline.
- This feature intentionally supersedes the earlier out-of-scope decision to ignore remote provider images and links (feature 003); it adds no photo identification, image upload, gallery hosting, or server-side image processing.
- Cached provider content remains excluded from backups/exports; only the plant and species definition data continues to be portable.
