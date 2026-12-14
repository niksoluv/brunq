/** Display labels shared by the plant screens. */
import type { SpeciesRow } from "../../data/repositories";
import type { ActivityType, SpeciesBaseline } from "../../domain/types";
import type { DueState } from "../../domain/types";

/** data-model.md → Plant.speciesId (null): this label everywhere shown. */
export const GENERIC_SPECIES_LABEL = "Species unknown — generic plan";

/** Conservative generic watering interval for species-unknown plants
 *  (spec edge case: clearly-labeled conservative plan). */
export const GENERIC_WATERING_DAYS = 14;

export function plantTitle(
  plant: { displayName?: string },
  species?: SpeciesRow | null,
): string {
  if (plant.displayName !== undefined && plant.displayName.length > 0) {
    return plant.displayName;
  }
  if (species !== undefined && species !== null) return species.commonName;
  return "Unnamed plant";
}

export function speciesLabel(
  plant: { speciesId: string | null },
  species?: SpeciesRow | null,
): string {
  if (plant.speciesId === null || species === undefined || species === null) {
    return GENERIC_SPECIES_LABEL;
  }
  return `${species.commonName} (${species.botanicalName})`;
}

export const ACTIVITY_LABEL: Record<ActivityType, string> = {
  watering: "Watering",
  fertilizing: "Fertilizing",
  repotting: "Repotting",
  humidity: "Humidity",
};

/** Past-tense confirmation for the completion notice (007 UX-03): an
 *  immediate "Watered Fern A" beats a bare date change for trust. */
export const COMPLETED_VERB: Record<ActivityType, string> = {
  watering: "Watered",
  fertilizing: "Fertilized",
  repotting: "Repotted",
  humidity: "Tended",
};

export const DUE_STATE_LABEL: Record<DueState, string> = {
  overdue: "Overdue",
  due_today: "Due today",
  upcoming: "Upcoming",
};

/** Scheduling subset of the catalog care baseline for the domain rules. */
export function toDomainBaseline(
  careBaseline: SpeciesRow["careBaseline"],
): SpeciesBaseline {
  return {
    speciesId: "",
    wateringIntervalDays: careBaseline.wateringIntervalDays,
    fertilizingIntervalDays: careBaseline.fertilizingIntervalDays,
    repottingIntervalDays: careBaseline.repottingIntervalDays,
    humidityCare: careBaseline.humidityCare ?? "none",
  };
}
