# Contract: Plant Imagery UI (005)

Feature: [plan.md](../plan.md) · Governs the new design atoms and the two screens.
All existing 002/003/004 contracts remain in force unless explicitly extended
here. Screens import UI only through `src/design/index.ts`.

## 1. `PlantImage` atom (`src/design/atoms/PlantImage.tsx`)

```ts
function PlantImage(props: {
  src?: string | null;
  alt: string;                        // plant title
  variant: "thumbnail" | "hero";
}): React.ReactElement
```

- With a usable `src`: renders an image element (`loading="lazy"`,
  `decoding="async"`, `referrerPolicy="no-referrer"`, object-fit cover) in a
  fixed-aspect slot (`thumbnail` square, `hero` 4:3) so layout never shifts.
- With no `src` **or** after a load error: renders a themed placeholder (existing
  tokens only) announced as `` `${alt} — no photo available` ``, and never a
  broken-image icon.
- Exposes `data-image-state="image" | "placeholder"` on the root. Decorative
  duplication is avoided: the image's own `alt` is the plant title.

## 2. `ExternalLink` atom (`src/design/atoms/ExternalLink.tsx`)

```ts
function ExternalLink(props: {
  href: string;
  children: React.ReactNode;
  ariaLabel?: string;
}): React.ReactElement
```

- Real link with `target="_blank"` and `rel="noopener noreferrer"`; visible text;
  `data-external="true"`. Used for the provider plant page and the image license.
- The caller supplies only already-validated public `https:` destinations.

## 3. Plants list composition (`plant-list/PlantListScreen.tsx`)

- One live read joins plants → species → identity-checked cached snapshot and
  yields each plant's thumbnail image.
- Card layout: thumbnail at the leading edge, then the existing title/species/
  due line. A short, muted credit `Photo: Perenual` appears only when the card
  has an image.
- No image: `PlantImage` placeholder; no credit line; no image request.
- The existing whole-card navigation, keyboard activation, ordering, badges, and
  empty state are unchanged.

## 4. Plant info leading card composition (`plant-detail/ScheduleCard.tsx`)

- `ScheduleCard` accepts optional `image` and `providerPageUrl` props supplied by
  `PlantDetailScreen` from the identity-checked snapshot and confirmed match.
- With an image: hero `PlantImage` in the header area, then a muted credit line —
  `Photo: Perenual` plus the license name linking `licenseUrl` when present
  (`data-license-url`) — and the existing name/botanical/location block.
- With a confirmed match (image or not): a visible `View on Perenual`
  `ExternalLink` to the derived public species page.
- No match: placeholder image, no credit, no provider link. (A confirmed match
  with no cached snapshot still shows the provider link; only the image/credit
  are absent.)
- Schedule rows, the action rail, inline editing, and failure messages are
  unchanged and keep their relative order below the header.

## 5. Read rules

- Images and credits appear only from the identity-checked snapshot
  (`careInfoRepository.perenualSnapshot(speciesId, selectedExternalId)`).
  The provider page link comes from the confirmed match identity (spec FR-007,
  data-model.md) via `perenualSpeciesPageUrl`, not from the snapshot.
- Rendering performs no API request; cached images stay visible when enrichment is
  currently disabled; offline shows the browser-cached image or the placeholder.
- A previous identity's image is never shown after a match change.

## 6. Both schemes, accessibility, text

- Existing theme tokens only (surface for the placeholder, muted text for
  credits); legible in light and dark.
- Alt text is `plantTitle(plant, species)`; credit/license and link labels are
  English and user-readable, including the new-tab behavior in the link's
  accessible name.

## 7. Test hooks

| Hook | Where | Purpose |
|---|---|---|
| `data-image-state` | `PlantImage` | Image vs placeholder |
| `data-external="true"` | provider/license links | Link presence/destination |
| `data-license-url` | license link | License metadata rendering |
| existing `data-activity`, `data-variant` | unchanged | Row/card assertions |
