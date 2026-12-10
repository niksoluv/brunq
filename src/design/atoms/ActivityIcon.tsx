import SvgIcon from "@mui/material/SvgIcon";
import type { ActivityType } from "../../domain/types";

/**
 * Hand-rolled per-type glyphs (004 research.md R2): four small inline SVGs
 * instead of an icon package. Decorative only — callers own the accessible
 * name; the `data-activity` hook ties the glyph to its row/action.
 */
const GLYPHS: Record<ActivityType, React.ReactNode> = {
  // Droplet.
  watering: (
    <path d="M12 2.6c-3.4 4.5-6 7.9-6 11.1a6 6 0 0 0 12 0c0-3.2-2.6-6.6-6-11.1z" />
  ),
  // Scattered fertilizer granules.
  fertilizing: (
    <>
      <circle cx="8.5" cy="8" r="2.2" />
      <circle cx="15" cy="7" r="1.7" />
      <circle cx="12" cy="13" r="2.6" />
      <circle cx="17" cy="15.5" r="1.6" />
      <circle cx="7" cy="16" r="1.4" />
    </>
  ),
  // A plant pot with its rim.
  repotting: (
    <>
      <path d="M6.5 9.5h11l-1.1 9.2a2 2 0 0 1-2 1.8h-4.8a2 2 0 0 1-2-1.8L6.5 9.5z" />
      <path d="M5.5 6.5h13l-.8 3H6.3l-.8-3z" />
    </>
  ),
  // Mist lines.
  humidity: (
    <path
      d="M4 8h6M14 8h6M4 13h9M17 13h3M4 18h5M13 18h7"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  ),
};

export function ActivityIcon(props: { type: ActivityType }): React.ReactElement {
  return (
    <SvgIcon
      viewBox="0 0 24 24"
      aria-hidden="true"
      data-activity={props.type}
    >
      {GLYPHS[props.type]}
    </SvgIcon>
  );
}
