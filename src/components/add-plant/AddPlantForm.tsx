import { useState } from "react";
import {
  newId,
  plantsRepository,
  type PlantRow,
  type SpeciesRow,
} from "../../data/repositories";
import { createCarePlan, todayISO } from "../../domain/schedule";
import {
  GENERIC_WATERING_DAYS,
  speciesLabel,
  toDomainBaseline,
} from "../shared/labels";
import { Banner, Button, Card, TextField, Typography } from "../../design";

/**
 * Add-plant form (FR-002/FR-003). `species === null` saves the species-
 * unknown generic plan (spec edge case); the label is shown in the form.
 * Nickname/location optional, capped at 60 chars
 * (data-model.md → Plant.displayName / Plant.location).
 */
export function AddPlantForm(props: {
  species: SpeciesRow | null;
  onSaved: (plant: PlantRow) => void;
}): React.ReactElement {
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [error, setError] = useState<string | null>(null);

  const addPlant = async (): Promise<void> => {
    setError(null);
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
          Species: <strong>{speciesLabel({ speciesId: props.species?.id ?? null }, props.species)}</strong>
        </Typography>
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
