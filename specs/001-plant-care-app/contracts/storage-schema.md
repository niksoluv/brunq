# Contract: Storage Schema (Dexie)

**Feature**: `001-plant-care-app` | **Status**: v1 | **Implemented in**: `src/data/db.ts`

Single IndexedDB database `brunq-plant-care`, version 1. Entity semantics in
[data-model.md](../data-model.md). All access goes through
`src/data/repositories.ts` — components never touch the DB object directly.

## Stores

```ts
import Dexie, { Table } from "dexie";

export interface SpeciesTable extends Table<SpeciesRow, string> {}    // key: slug
export interface PlantsTable extends Table<PlantRow, string> {}        // key: uuid
export interface CareLogTable extends Table<CareLogRow, string> {}     // key: uuid
export interface CareInfoTable extends Table<CareInfoRow, string> {}   // key: `${speciesId}::${sourceId}`
export interface SettingsTable extends Table<SettingsRow, string> {}   // key: "settings"

export const db = new Dexie("brunq-plant-care") as Dexie & {
  species: SpeciesTable;
  plants: PlantsTable;
  careLog: CareLogTable;
  careInfo: CareInfoTable;
  settings: SettingsTable;
};

db.version(1).stores({
  species:   "id, botanicalName",
  plants:    "id, speciesId",
  careLog:   "id, [plantId+completedAt], activityType",
  careInfo:  "id, speciesId, fetchedAt",
  settings:  "id",
});
```

## Rules

1. **Seeding**: on app start, if `species` is empty → load
   `src/data/seed/species.json` (50 species). Idempotent: re-runs only after
   an explicit "reset catalog" action, never overwrites during normal use.
2. **Dates**: stored as ISO calendar dates (`YYYY-MM-DD`, local) for
   scheduling fields; ISO datetime for `fetchedAt`. No Date objects inside
   rows (structured-clone + export simplicity).
3. **Cascade**: deleting a `plants` row deletes its `careLog` entries in the
   same transaction (FR-015). Species rows are never user-deletable.
4. **Immutability**: `careLog` rows are insert-only; corrections come from
   delete-plant only. Nothing else may UPDATE a log row.
5. **Settings**: at most one row, id `"settings"`; created lazily with
   defaults; `enrichmentApiKey` never leaves this store (excluded from
   export; research §R10).
6. **Live queries**: React views consume stores via `useLiveQuery`
   (dexie-react-hooks); writes go through repositories so the live-query
   layer is the only cache.

## Repository surface (typed)

```ts
plants.list(): Promise<PlantRow[]>
plants.get(id): Promise<PlantRow | undefined>
plants.add(row): Promise<void>          // with derived activities, computed in domain
plants.update(id, patch): Promise<void> // adjustments & settings only — never id/addedAt
plants.delete(id): Promise<void>        // cascades careLog (tx)

careLog.byPlant(plantId): Promise<CareLogRow[]>        // ordered by completedAt desc
careLog.add(row): Promise<void>                        // the only log mutation

species.search(q: string): Promise<SpeciesRow[]>       // ranking per domain contract
species.all(): Promise<SpeciesRow[]>

careInfo.bySpecies(speciesId): Promise<CareInfoRow[]>
careInfo.upsert(row): Promise<void>

settings.get(): Promise<SettingsRow>                   // never undefined — lazy default create
settings.save(row): Promise<void>
```

Error policy: repository methods never swallow failures; Dexie errors bubble
to the caller and surface in the UI error states (constitution principle V).
