import { useState } from "react";
import {
  newId,
  plantsRepository,
  type PlantRow,
  type SpeciesRow,
} from "../../data/repositories";
import {
  type ExternalSpeciesDraft,
} from "../../services/enrichment";
import { createCarePlan, todayISO } from "../../domain/schedule";
import {
  GENERIC_WATERING_DAYS,
  speciesLabel,
  toDomainBaseline,
} from "../shared/labels";
import { Banner, Button, Card, Stack, TextField, Typography } from "../../design";

/**
 * Add-plant form (FR-002/FR-003). `species === null` saves the species-
 * unknown generic plan (spec edge case); the label is shown in the form.
 * With an `external` draft (003 US3/T038) the form shows the attributed
 * preview and the SOURCE-LABELED, EDITABLE starting plan, and the confirmed
 * interval is validated (integer 1–120) before saving.
 */
export function AddPlantForm(props: {
  species: SpeciesRow | null;
  onSaved: (plant: PlantRow) => void;
  external?: {
    draft: ExternalSpeciesDraft;
    /** Confirms the final interval; the screen persists transactionally. */
    onConfirm: (
      intervalDays: number,
      local: { displayName?: string; location?: string },
    ) => void;
  };
}): React.ReactElement {
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const external = props.external;
  // The proposal value pre-fills; an explicit valid integer 1–120 must be
  // confirmed (data-model §4) — an empty field invalidates the confirm.
  const [intervalText, setIntervalText] = useState(
    external?.draft.proposal.wateringIntervalDays !== undefined
      ? String(external.draft.proposal.wateringIntervalDays)
      : "",
  );
  const isExternal = external !== undefined;
  const intervalValid =
    !isExternal ||
    (/^\d+$/.test(intervalText) &&
      Number(intervalText) >= 1 &&
      Number(intervalText) <= 120);

  const addPlant = async (): Promise<void> => {
    setError(null);
    if (isExternal) {
      if (!intervalValid) {
        setError("Choose a whole number of days from 1 to 120 for the watering plan.");
        return;
      }
      external.onConfirm(Number(intervalText), {
        displayName: name.trim().slice(0, 60),
        location: location.trim().slice(0, 60),
      });
      return;
    }
    const addedAt = todayISO();
    const activities = createCarePlan(
      props.species === null
        ? {
            speciesId: "unknown",
            wateringIntervalDays: GENERIC_WATERING_DAYS,
            humidityCare: "none",
          }
        : toDomainBaseline(props.species.careBaseline),
      [],
      addedAt,
    );
    const row: PlantRow = {
      id: newId(),
      speciesId: props.species === null ? null : props.species.id,
      displayName: name.trim().slice(0, 60) || undefined,
      location: location.trim().slice(0, 60) || undefined,
      addedAt,
      activities,
    };
    try {
      await plantsRepository.add(row);
      setName("");
      setLocation("");
      props.onSaved(row);
    } catch (caught: unknown) {
      console.error("Saving plant failed:", caught);
      setError(
        caught instanceof Error ? caught.message : "Saving the plant failed.",
      );
    }
  };

  return (
    <Card>
      <form
        noValidate
        style={{ display: "grid", gap: 12, maxWidth: 480 }}
        onSubmit={(event) => {
          event.preventDefault();
          void addPlant();
        }}
      >
        <Typography variant="muted">
          Species:{" "}
          <strong>
            {isExternal && external !== undefined
              ? `${external.draft.summary.commonName} (${external.draft.summary.scientificNames.join("; ")})`
              : speciesLabel({ speciesId: props.species?.id ?? null }, props.species)}
          </strong>
        </Typography>
        {isExternal && external !== undefined ? (
          <>
            {/* External preview (T038): attributed, plain text, before save. */}
            <Stack gap={0.5}>
              {external.draft.details.description !== undefined ? (
                <Typography>{external.draft.details.description}</Typography>
              ) : null}
              {external.draft.careGuides.map((section) => (
                <Stack key={section.id} gap={0}>
                  <Typography>
                    <strong>{section.type}</strong>
                  </Typography>
                  <Typography>{section.description}</Typography>
                </Stack>
              ))}
              <Typography variant="attribution">
                Source: {external.draft.sourceName} · {external.draft.sourceUrl} ·
                Fetched: {external.draft.fetchedAt}
              </Typography>
            </Stack>
            {/* Source-labeled, EDITABLE starting plan (data-model §4). */}
            <Typography variant="muted">
              {external.draft.proposal.origin === "perenual"
                ? `Perenual-supplied watering interval — water every ${external.draft.proposal.wateringIntervalDays} days.`
                : "Generic starting point — water every 14 days."}{" "}
              Only watering is proposed; you can add missing activities later.
            </Typography>
            <TextField
              id="watering-interval"
              label="Watering interval (days)"
              value={intervalText}
              type="number"
              min={1}
              max={120}
              inputAriaLabel="Watering interval (days)"
              onChange={setIntervalText}
            />
            {!intervalValid ? (
              <Banner kind="error" role="alert">
                Choose a whole number of days from 1 to 120.
              </Banner>
            ) : null}
          </>
        ) : null}
        <TextField
          id="plant-name"
          label="Name"
          value={name}
          maxLength={60}
          placeholder="Optional — e.g. Kitchen pothos"
          onChange={setName}
        />
        <TextField
          id="plant-location"
          label="Location"
          value={location}
          maxLength={60}
          placeholder="Optional — e.g. living room"
          onChange={setLocation}
        />
        {error !== null ? (
          <Banner kind="error" role="alert">
            {error}
          </Banner>
        ) : null}
        <Button type="submit" variant="primary">
          Save plant
        </Button>
      </form>
    </Card>
  );
}
