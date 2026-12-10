# Contract: Design-Layer Additions (004)

Feature: [plan.md](./plan.md) · Applies to `src/design/**` public surface per the
002 design-layer contract (`specs/002-mui-atomic-ui/contracts/design-layer.md`):
screens import UI only through `src/design/index.ts`; theme values stay the single
source of visual truth. All additions below are backward compatible — existing
imports and props keep working.

## 1. `ActivityIcon` atom (`src/design/atoms/ActivityIcon.tsx`)

```ts
function ActivityIcon(props: { type: ActivityType }): React.ReactElement
```

- Renders one distinct inline-SVG glyph per activity type inside MUI `SvgIcon`
  (24×24, `currentColor`), mapping: watering → droplet, fertilizing → granules,
  repotting → pot, humidity → mist.
- Decorative only: sets `aria-hidden="true"`; exposed test hook
  `data-activity={type}`.
- Pure/presentational; no state, no theme lookup beyond inherited `currentColor`.

## 2. `ActivityAction` atom (`src/design/atoms/ActivityAction.tsx`)

```ts
function ActivityAction(props: {
  type: ActivityType;          // selects the glyph
  label: string;               // complete accessible name, e.g. "Complete Watering for Orchid"
  onClick: () => void;
  disabled?: boolean;          // also set while busy
  busy?: boolean;              // per-action in-flight marker → aria-disabled + test hook
}): React.ReactElement
```

- Circular icon button over MUI `IconButton` (round); contains `ActivityIcon`; MUST
  set `aria-label={label}`; sets `data-activity={type}` and, when busy,
  `data-busy="true"`; no visible busy spinner inside the button itself (the card
  communicates busy via the disabled state).
- Does NOT own completion logic, error state, or repository access — the host
  component wires `completeCareActivity` (modular-by-contract: the atom is
  presentational and independently testable).

## 3. `Typography` extension: optional `color` role

```ts
color?: "primary" | "warning" | "info" | "text-secondary"
```

- Forwarded to MUI Typography's color resolution using only existing scheme
  tokens (`primary`/`warning`/`info` palette entries; `text-secondary` →
  `text.secondary`). Default behavior when the prop is absent is byte-for-byte
  unchanged; existing variants keep their rendering.
- This is the mechanism the leading card uses to color date values (FR-003).

## 4. Activity-type → color-role mapping (`src/design/activityColor.ts`)

```ts
export const ACTIVITY_DATE_COLOR: Record<ActivityType, "primary" | "warning" | "info" | "text-secondary">;
// watering → "info"; fertilizing → "warning"; humidity → "primary"; repotting → "text-secondary"
```

- Owned by the design layer (visual value); exported through `src/design/index.ts`.
- Unknown future types must fail typecheck rather than silently falling back to a
  default color.
- Overdue/due-today emphasis is NOT part of this mapping — it stays the host row's
  `StatusPill` responsibility (soft-tone chip + text label), so type color and due
  state remain orthogonal encodings.

## 5. Updated `src/design/index.ts` exports

```ts
export { ActivityIcon } from "./atoms/ActivityIcon";
export { ActivityAction } from "./atoms/ActivityAction";
export { ACTIVITY_DATE_COLOR } from "./activityColor";
```

plus the widened `Typography` prop type (already exported type `TypographyVariant`
gains a sibling color union if needed for typing).

## Invariants

1. No new package dependency; additions rely only on `@mui/material`'s existing
   `IconButton`/`SvgIcon` and the current schemes.
2. No new palette/color/token values; both schemes must resolve every role without
   hard-coded hex in components.
3. Screen components never import MUI primitives directly for these elements —
   only the atoms above via `src/design`.
4. English accessibility text is supplied by the caller (shared labels), keeping
   user-facing copy in one vocabulary layer (`src/components/shared/labels.ts`).
