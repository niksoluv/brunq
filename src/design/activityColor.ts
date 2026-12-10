import type { ActivityType } from "../domain/types";

export type ActivityDateColor = "primary" | "warning" | "info" | "text-secondary";

/**
 * Activity-type → next-due date color role (004 contracts/design-layer.md §4,
 * data-model.md §Presentation mapping). Design-owned single source of the
 * visual convention: the record is exhaustive over `ActivityType`, so a new
 * activity type fails typecheck instead of silently falling back to a color.
 * Overdue/due-today emphasis is NOT part of this mapping — the row's
 * `StatusPill` carries that, keeping type and due state orthogonal.
 */
export const ACTIVITY_DATE_COLOR: Record<ActivityType, ActivityDateColor> = {
  watering: "info",
  fertilizing: "warning",
  humidity: "primary",
  repotting: "text-secondary",
};
