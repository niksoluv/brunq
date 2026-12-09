import { useState } from "react";
import SpeciesSearch from "./SpeciesSearch";
import { AddPlantForm } from "./AddPlantForm";
import { navigate } from "../../router";
import { speciesLabel } from "../shared/labels";
import type { PlantRow, SpeciesRow } from "../../data/repositories";

/**
 * Add-plant flow (US1): search → select → optional details → save →
 * navigate to the detail page (quickstart scenario 1).
 */
export function AddPlantScreen(): React.ReactElement {
  const [selected, setSelected] = useState<SpeciesRow | null>(null);
  const [genericMode, setGenericMode] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const speciesForRow: SpeciesRow | null = genericMode ? null : selected;
  const savedLabel = speciesLabel(
    { speciesId: speciesForRow?.id ?? null },
    speciesForRow,
  );

  return (
    <>
      <h2 className="screen-title">Add plant</h2>
      {savedMessage === null ? (
        <>
          <SpeciesSearch
            onSelect={(species) => {
              setGenericMode(false);
              setSelected(species);
            }}
          />
          <button
            type="button"
            className="btn"
            onClick={() => {
              setGenericMode(true);
              setSelected(null);
            }}
          >
            Plant not in the list? Add without species knowledge
          </button>
          {selected !== null || genericMode ? (
            <div className="card" style={{ marginTop: 16 }}>
              <AddPlantForm
                species={speciesForRow}
                onSaved={(plant: PlantRow) => {
                  setSavedMessage(`Saved ${savedLabel}`);
                  navigate(`/plant/${plant.id}`);
                }}
              />
            </div>
          ) : null}
        </>
      ) : (
        <div className="banner banner-info" role="status">
          Plant saved — {savedLabel}. Opening its page…{" "}
          <button
            type="button"
            className="btn"
            onClick={() => {
              setSavedMessage(null);
              setGenericMode(false);
              setSelected(null);
            }}
          >
            Add another plant
          </button>
        </div>
      )}
    </>
  );
}
