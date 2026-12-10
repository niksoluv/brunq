import {
  careInfoRepository,
  type CareInfoRow,
  type PerenualImage,
  type SpeciesRow,
} from "../data/repositories";

/**
 * The confirmed provider identity for a species (005 FR-009 identity rule):
 * the selected external id only when the persisted match is `matched` with a
 * usable numeric id. One helper so the list, detail screen, and care-info
 * section cannot drift on this rule.
 */
export function confirmedExternalId(
  species: SpeciesRow | null | undefined,
): number | null {
  const match = species?.perenual;
  return match?.state === "matched" && typeof match.selectedId === "number"
    ? match.selectedId
    : null;
}

/**
 * Render-time identity guard: returns the snapshot's image only while the
 * snapshot belongs to the CURRENT confirmed identity. Needed because
 * `useLiveQuery` retains the previous result across a deps change.
 */
export function identityCheckedImage(
  snapshot: CareInfoRow | null | undefined,
  selectedId: number | null,
): PerenualImage | undefined {
  if (selectedId === null || snapshot === null || snapshot === undefined) {
    return undefined;
  }
  if (snapshot.externalSpeciesId !== selectedId) return undefined;
  return snapshot.payload.speciesDetails?.image;
}

/** Reads the identity-checked cached image for a species (no request). */
export async function loadPerenualImage(
  species: SpeciesRow | null | undefined,
): Promise<PerenualImage | undefined> {
  const selectedId = confirmedExternalId(species);
  if (species === null || species === undefined || selectedId === null) {
    return undefined;
  }
  const snapshot = await careInfoRepository.perenualSnapshot(
    species.id,
    selectedId,
  );
  return identityCheckedImage(snapshot, selectedId);
}
