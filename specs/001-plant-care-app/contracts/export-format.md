# Contract: Export/Backup Format v1

**Feature**: `001-plant-care-app` | **Status**: v1 | **Implemented in**: `src/data/export.ts`

FR-013 / SC-006 / data-model §Settings. The file is the portability bridge
between devices (and the future Android version).

## Document

```json
{
  "format": "brunq2.0-backup",
  "version": 1,
  "exportedAt": "2026-12-08T14:30:00.000Z",
  "plants": [
    {
      "id": "0f2c6a4e-59c1-4de2-a8c2-3f6a1a1b2c01",
      "speciesId": "monstera-deliciosa",
      "displayName": "Big monstera",
      "location": "living room",
      "addedAt": "2026-11-20",
      "activities": [
        {
          "type": "watering",
          "intervalDays": 7,
          "lastCompletedAt": "2026-12-05",
          "nextDueAt": "2026-12-12"
        }
      ],
      "logEntries": [
        {
          "id": "c1a7…",
          "type": "watering",
          "completedAt": "2026-12-05",
          "note": "soil was very dry"
        }
      ]
    }
  ]
}
```

## Invariants

1. `format` is exactly `brunq2.0-backup`; `version` is exactly `1` (integer).
   Anything else is rejected at import with a specific message.
2. `exportedAt` is an ISO-8601 datetime string.
3. Date fields inside plants (`addedAt`, `lastCompletedAt`, `nextDueAt`,
   `completedAt`) are ISO calendar dates (`YYYY-MM-DD`) — matching storage
   (contracts/storage-schema.md).
4. `speciesId` is either a catalog slug or `null` (species-unknown plant).
   Null is legal; a slug missing from the current catalog degrades to the
   species-unknown generic plan at import, preserving the plant and its
   history (never rejected, never dropped).
5. `plants` may be empty (exporting a zero collection is valid).
6. `logEntries[].id` must be unique within the document; `id` uniqueness
   across plants is enforced by regeneration on collision (see rules).

## Export rules

1. Contains: plants (with activities), log entries, adjustments-as-intervals.
2. Excludes, deliberately: the species catalog (re-seeded from the bundle),
   `careInfo` cache (refetchable), and `settings` — `notificationsEnabled`
   is device-local preference; `enrichmentApiKey` is a device-local secret
   (data-model §Settings).

## Import rules

1. Two-step confirmation before any write (destructive operation, FR-015
   spirit). Nothing is written until the second confirmation.
2. Schema validation runs in full **before** any mutation; the first
   validation error aborts with a specific, user-visible message naming the
   field (constitution principle V — failures visible, never swallowed).
3. Import is **replace-all**: current plants + care log are wiped after the
   confirm step, then the document is inserted. This is a restore, not a
   merge (documented UX: "Restoring replaces your current collection and
   history.").
4. `nextDueAt` is **never trusted from the file** — recomputed via
   `domain.anchorOf + nextDue` from `lastCompletedAt`/`addedAt` (defense in
   depth; keeps math canonical).
5. Plant/log IDs colliding with live rows get fresh uuids (regenerated
   during insert).
6. Species-unknown plants (missing/null slug) import as generic-plan plants
   and are labeled "Species unknown — generic plan" in the UI.
