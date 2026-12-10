import { useState } from "react";
import SpeciesSearch, { type ExternalPick } from "./SpeciesSearch";
import { AddPlantForm } from "./AddPlantForm";
import { navigate } from "../../router";
import { speciesLabel } from "../shared/labels";
import type { PlantRow, SpeciesRow } from "../../data/repositories";
import {
  defaultEnrichmentService,
  EnrichmentGateError,
  type EnrichmentService,
  type ExternalSpeciesDraft,
} from "../../services/enrichment";
import { PerenualError } from "../../services/perenual";
import { Banner, Button, Card, Typography } from "../../design";

/** Visible safe preview failure; raw provider errors are never rendered. */
function safePreviewMessage(error: unknown): string {
  if (error instanceof PerenualError || error instanceof EnrichmentGateError) {
    return error.message;
  }
  return "The Perenual preview is unavailable right now.";
}

/**
 * Add-plant flow (US1 + US3): search → select (bundled, duplicate, or
 * external) → external preview with a source-labeled editable plan review →
 * save → navigate to the detail page. The bundled and species-unknown
 * flows are unchanged and remain available while external search or the
 * preview fails (contract add-plant rules).
 */
export function AddPlantScreen(props: {
  enrichment?: EnrichmentService;
} = {}): React.ReactElement {
  const [selected, setSelected] = useState<SpeciesRow | null>(null);
  const [genericMode, setGenericMode] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [preview, setPreview] = useState<ExternalSpeciesDraft | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewProblem, setPreviewProblem] = useState<string | null>(null);
  const perenual = props.enrichment ?? defaultEnrichmentService();

  const speciesForRow: SpeciesRow | null = genericMode ? null : selected;
  const savedLabel = speciesLabel(
    { speciesId: speciesForRow?.id ?? null },
    speciesForRow,
  );

  const onPickExternal = async (pick: ExternalPick): Promise<void> => {
    setGenericMode(false);
    setSelected(null);
    setPreview(null);
    setPreviewProblem(null);
    setPreviewBusy(true);
    try {
      const draft = await perenual.previewExternalSpecies(pick.summary.id);
      setPreview(draft);
    } catch (error: unknown) {
      setPreviewProblem(safePreviewMessage(error));
    } finally {
      setPreviewBusy(false);
    }
  };

  const onConfirmExternal = async (
    intervalDays: number,
    local: { displayName?: string; location?: string },
  ): Promise<void> => {
    if (preview === null) return;
    setPreviewProblem(null);
    setPreviewBusy(true);
    try {
      const plant = await perenual.addExternalPlant({
        draft: preview,
        confirmedWateringIntervalDays: intervalDays,
        displayName: local.displayName,
        location: local.location,
      });
      setSavedMessage(
        `Saved ${preview.summary.commonName} (${preview.summary.scientificNames[0]}).`,
      );
      navigate(`/plant/${plant.id}`);
    } catch (error: unknown) {
      // Rollback-safe, sanitized failure; the preview stays editable.
      setPreviewProblem(
        error instanceof PerenualError || error instanceof EnrichmentGateError
          ? error.message
          : "The external plant could not be saved. Try again.",
      );
    } finally {
      setPreviewBusy(false);
    }
  };

  return (
    <>
      <Typography variant="screenTitle">Add plant</Typography>
      {savedMessage === null ? (
        <>
          <SpeciesSearch
            enrichment={props.enrichment}
            onSelect={(species) => {
              setGenericMode(false);
              setSelected(species);
              setPreview(null);
              setPreviewProblem(null);
            }}
            onSelectExternal={(pick) => {
              void onPickExternal(pick);
            }}
          />
          <Button
            onClick={() => {
              setGenericMode(true);
              setSelected(null);
              setPreview(null);
              setPreviewProblem(null);
            }}
          >
            Plant not in the list? Add without species knowledge
          </Button>
          {previewBusy ? (
            <Typography variant="muted">Loading the Perenual preview…</Typography>
          ) : null}
          {previewProblem !== null ? (
            <Banner kind="warning">{previewProblem}</Banner>
          ) : null}
          {preview !== null ? (
            <Card>
              <AddPlantForm
                key={preview.summary.id}
                species={null}
                onSaved={(plant: PlantRow) => {
                  setSavedMessage(`Saved ${savedLabel}`);
                  navigate(`/plant/${plant.id}`);
                }}
                external={{
                  draft: preview,
                  onConfirm: (intervalDays, local) => {
                    void onConfirmExternal(intervalDays, local);
                  },
                }}
              />
            </Card>
          ) : selected !== null || genericMode ? (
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
                setPreview(null);
                setPreviewProblem(null);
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
