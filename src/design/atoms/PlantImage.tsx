import { useState } from "react";
import Box from "@mui/material/Box";
import { Typography } from "./Typography";

export interface PlantImageProps {
  /** Provider-supplied public https URL, already validated at the boundary. */
  src?: string | null;
  /** Accessible name — the plant title. */
  alt: string;
  /** Fixed-aspect slot: square thumbnail or 4:3 hero. */
  variant: "thumbnail" | "hero";
}

/** The fixed slot keeps layout stable whether or not a photo renders. */
const SLOT_SX = {
  thumbnail: { width: 56, height: 56, flexShrink: 0 },
  hero: { width: "100%", aspectRatio: "4 / 3" },
} as const;

/**
 * Plant image atom (005 contracts/plant-imagery-ui.md §1): a lazy,
 * async-decoded, referrer-free image in a fixed-aspect slot. A missing source
 * or a load error swaps to a themed placeholder announced as the plant plus
 * "no photo available" — never a broken-image icon. Only theme tokens are
 * used, and `data-image-state` is the stable test hook.
 */
export function PlantImage(props: PlantImageProps): React.ReactElement {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = props.src ?? undefined;
  const showImage = src !== undefined && src.length > 0 && failedSrc !== src;

  if (showImage) {
    return (
      <Box
        component="img"
        src={src}
        alt={props.alt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(src)}
        data-image-state="image"
        sx={{
          ...SLOT_SX[props.variant],
          display: "block",
          objectFit: "cover",
          border: 1,
          borderColor: "divider",
          borderRadius: 1,
        }}
      />
    );
  }

  return (
    <Box
      role="img"
      aria-label={`${props.alt} — no photo available`}
      data-image-state="placeholder"
      sx={{
        ...SLOT_SX[props.variant],
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "background.default",
        border: 1,
        borderColor: "divider",
        borderRadius: 1,
        color: "text.secondary",
        textAlign: "center",
        ...(props.variant === "thumbnail" ? { overflow: "hidden" } : {}),
      }}
    >
      <Typography variant="muted">No photo</Typography>
    </Box>
  );
}
