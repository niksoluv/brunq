import type { ExternalSpeciesSummary } from "../../data/repositories";
import { Stack, Typography } from "../../design";

/**
 * Accessible candidate picker (003 T022, data-model.md §2): lists the
 * persisted `PerenualMatch.candidates` only — common and scientific names —
 * and submits nothing except one of those persisted candidate IDs. The native
 * radio group keeps the flow keyboard-accessible; the choice is persisted by
 * the enrichment service and remembered for future retrievals (FR-006).
 */
export function SpeciesMatchPicker(props: {
  /** Stable per-plant radio group identity (collision-free option names). */
  speciesId: string;
  /** The persisted candidates — never a fresh provider response. */
  candidates: ExternalSpeciesSummary[];
  /** Fired with one persisted candidate ID when the user picks it. */
  onSelect: (externalId: number) => void;
  /** Disables the radios while the selection is being saved. */
  busy?: boolean;
}): React.ReactElement {
  if (props.candidates.length === 0) {
    // Empty-candidates guard: a persisted needsSelection record must never
    // render an empty radio group — the match retry stays the way forward.
    return (
      <div role="group" aria-label="Possible Perenual matches">
        <Typography variant="muted">
          No Perenual candidates remain — try matching again.
        </Typography>
      </div>
    );
  }
  return (
    <div role="group" aria-label="Possible Perenual matches">
      <Typography variant="groupHeading">Possible Perenual matches</Typography>
      <Typography variant="muted">
        Several Perenual species could match this plant. Pick the right one —
        your choice is remembered for future visits, and no details are
        loaded until you do.
      </Typography>
      <Stack gap={0.5}>
        {props.candidates.map((candidate) => (
          <Typography key={candidate.id} component="label">
            <input
              type="radio"
              name={`perenual-match-${props.speciesId}`}
              value={String(candidate.id)}
              disabled={props.busy === true}
              onChange={() => props.onSelect(candidate.id)}
            />{" "}
            {candidate.commonName}
            {candidate.scientificNames.length > 0 ? (
              <span style={{ opacity: 0.7 }}>
                {" — "}
                {candidate.scientificNames.join("; ")}
              </span>
            ) : null}
          </Typography>
        ))}
      </Stack>
    </div>
  );
}
