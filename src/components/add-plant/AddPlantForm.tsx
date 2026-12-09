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
    <form
      className="form-grid"
      onSubmit={(event) => {
        event.preventDefault();
        void addPlant();
      }}
    >
      <p>
        Species: <strong>{speciesLabel({ speciesId: props.species?.id ?? null }, props.species)}</strong>
      </p>
      <div>
        <label className="field-label" htmlFor="plant-name">
          Name
        </label>
        <input
          id="plant-name"
          value={name}
          maxLength={60}
          placeholder="Optional — e.g. Kitchen pothos"
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <div>
        <label className="field-label" htmlFor="plant-location">
          Location
        </label>
        <input
          id="plant-location"
          value={location}
          maxLength={60}
          placeholder="Optional — e.g. living room"
          onChange={(event) => setLocation(event.target.value)}
        />
      </div>
      {error !== null ? (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      ) : null}
      <button type="submit" className="btn btn-primary">
        Save plant
      </button>
    </form>
  );
}
