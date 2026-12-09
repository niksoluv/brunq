import { useState } from "react";
import {
  plantsRepository,
  type PlantRow,
  type SpeciesRow,
} from "../../data/repositories";
import { navigate } from "../../router";
import { ConfirmDialog } from "../shared/ConfirmDialog";

/**
 * Edit + delete (US4 / FR-002, FR-015). Deletion cascades plan, activities
 * and history behind an explicit confirmation.
 */
export function EditDeleteSection(props: {
  plant: PlantRow;
  species?: SpeciesRow | null;
}): React.ReactElement {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [name, setName] = useState(props.plant.displayName ?? "");
  const [location, setLocation] = useState(props.plant.location ?? "");
  const [error, setError] = useState<string | null>(null);

  const saveEdit = (event: React.FormEvent): void => {
    event.preventDefault();
    const trimmedName = name.trim().slice(0, 60);
    const trimmedLocation = location.trim().slice(0, 60);
    void plantsRepository
      .update(props.plant.id, {
        displayName: trimmedName.length > 0 ? trimmedName : undefined,
        location: trimmedLocation.length > 0 ? trimmedLocation : undefined,
      })
      .then(() => setEditing(false))
      .catch((caught: unknown) => {
        console.error("Edit failed:", caught);
        setError(caught instanceof Error ? caught.message : "Saving failed.");
      });
  };

  const confirmDelete = (): void => {
    void plantsRepository
      .delete(props.plant.id)
      .then(() => navigate("/plants"))
      .catch((caught: unknown) => {
        console.error("Delete failed:", caught);
        setDeleting(false);
      });
  };

  return (
    <>
      <div className="row-actions">
        <button
          type="button"
          className="btn"
          onClick={() => {
            setName(props.plant.displayName ?? "");
            setLocation(props.plant.location ?? "");
            setEditing(true);
          }}
        >
          Edit
        </button>
        <button
          type="button"
          className="btn btn-danger"
          onClick={() => setDeleting(true)}
        >
          Delete plant
        </button>
      </div>

      {editing ? (
        <form className="form-grid" onSubmit={saveEdit} style={{ marginTop: 16 }}>
          <div>
            <label className="field-label" htmlFor="edit-name">
              Plant name
            </label>
            <input
              id="edit-name"
              value={name}
              maxLength={60}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="edit-location">
              Plant location
            </label>
            <input
              id="edit-location"
              value={location}
              maxLength={60}
              onChange={(event) => setLocation(event.target.value)}
            />
          </div>
          {error !== null ? (
            <div className="banner banner-error" role="alert">
              {error}
            </div>
          ) : null}
          <div className="row-actions">
            <button type="submit" className="btn btn-primary">
              Save changes
            </button>
            <button type="button" className="btn" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      <ConfirmDialog
        open={deleting}
        title={`Delete ${props.plant.displayName ?? "plant"}?`}
        message="This removes the plant, its care plan, and its entire history from this device. This cannot be undone."
        confirmLabel="Yes, delete"
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(false)}
      />
    </>
  );
}
