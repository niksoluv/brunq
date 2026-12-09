import { useState } from "react";
import SpeciesSearch from "./SpeciesSearch";
import { AddPlantForm } from "./AddPlantForm";
import { navigate } from "../../router";
import { speciesLabel } from "../shared/labels";
import type { PlantRow, SpeciesRow } from "../../data/repositories";
import { Banner, Button, Card, Typography } from "../../design";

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
      <Typography variant="screenTitle">Add plant</Typography>
      {savedMessage === null ? (
        <>
          <SpeciesSearch
            onSelect={(species) => {
              setGenericMode(false);
              setSelected(species);
            }}
          />
          <Button
            onClick={() => {
              setGenericMode(true);
              setSelected(null);
            }}
          >
            Plant not in the list? Add without species knowledge
          </Button>
          {selected !== null || genericMode ? (
            <Card>
              <AddPlantForm
                species={speciesForRow}
                onSaved={(plant: PlantRow) => {
                  setSavedMessage(`Saved ${savedLabel}`);
                  navigate(`/plant/${plant.id}`);
                }}
              />
            </Card>
          ) : null}
        </>
      ) : (
        <div role="status">
          <Banner kind="info" role="status">
            Plant saved — {savedLabel}. Opening its page…{" "}
            <Button
              onClick={() => {
                setSavedMessage(null);
                setGenericMode(false);
                setSelected(null);
              }}
            >
              Add another plant
            </Button>
          </Banner>
        </div>
      )}
    </>
  );
}
