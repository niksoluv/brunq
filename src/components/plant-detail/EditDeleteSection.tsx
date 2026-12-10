import { useState } from "react";
import {
  plantsRepository,
  type PlantRow,
  type SpeciesRow,
} from "../../data/repositories";
import { navigate } from "../../router";
import { Banner, Button, Card, Stack, TextField, ConfirmDialog } from "../../design";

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
    <section aria-label="Manage plant">
      <Card>
        <Stack gap={1} wrap>
          <Button
            onClick={() => {
              setName(props.plant.displayName ?? "");
              setLocation(props.plant.location ?? "");
              setEditing(true);
            }}
          >
            Edit
          </Button>
          <Button variant="danger" onClick={() => setDeleting(true)}>
            Delete plant
          </Button>
        </Stack>
      </Card>

      {editing ? (
        <Card>
          <form
            noValidate
            style={{ display: "grid", gap: 12, maxWidth: 480 }}
            onSubmit={saveEdit}
          >
            <TextField
              id="edit-name"
              label="Plant name"
              value={name}
              maxLength={60}
              onChange={setName}
            />
            <TextField
              id="edit-location"
              label="Plant location"
              value={location}
              maxLength={60}
              onChange={setLocation}
            />
            {error !== null ? (
              <Banner kind="error" role="alert">
                {error}
              </Banner>
            ) : null}
            <Stack gap={1}>
              <Button type="submit" variant="primary">
                Save changes
              </Button>
              <Button onClick={() => setEditing(false)}>Cancel</Button>
            </Stack>
          </form>
        </Card>
      ) : null}

      <ConfirmDialog
        open={deleting}
        title={`Delete ${props.plant.displayName ?? "plant"}?`}
        message="This removes the plant, its care plan, and its entire history from this device. This cannot be undone."
        confirmLabel="Yes, delete"
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(false)}
      />
    </section>
  );
}
