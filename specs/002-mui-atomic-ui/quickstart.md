# Quickstart: 002-mui-atomic-ui Validation Guide

Prerequisites: Node ≥ 20, `npm install` (installs the additions to `@mui/material@^9`, `@emotion/*`, `react-is` pin/override, `@fontsource/roboto` — see research §R1/§R2/§R4).

## Automated gates (run after every migration pass)

```bash
npm run typecheck   # tsc --noEmit clean
npm run lint        # includes the design-layer import-boundary gate (contract rule 2): zero violations
npm test            # ALL suites green: tests/unit, tests/contract, tests/component (existing, selector-only adaptations), tests/design (new, one per wrapper)
npm run build       # production bundle + PWA service worker; succeeds with fonts precached
```

Pass gate order per the constitution: the new wrapper's `tests/design/` suite exists and **fails first** → implement → all gates green → next pass.

## Size budget check (FR-011 / SC-003)

After `npm run build`:

```bash
du -sh dist         # raw bytes as before — compare against: baseline 385 KB, ceiling 771 KB
```

Record the per-pass number; the final measurement is written to `plan.md` §Bundle Delta.

## Manual smoke journey (each pass + final)

1. `npm run dev` → open the app.
2. **Dark mode** (FR-003/SC-005): switch OS (or devtools emulation) light↔dark while open — colors flip live, ≤ 1 s, no toggle, no reload, no wrong-colored flash.
3. **Add plant** (US2): combobox shows matching species as you type (common + botanical names) → select → save → plant created with a care plan identical in structure to v1.
4. **Overview** (US3): task groups Overdue/Due today/Upcoming with pills as v1 → press **Complete** on a due task.
5. **Plant detail** (US4): completed item appears in history; adjust plan changes only future occurrences; delete plant requires confirmation and cancel keeps everything.
6. **Settings** (US4): export backup downloads; import round-trips through the double confirmation.
7. **Offline** (SC-004): `npm run build && npm run preview`, then airplane/devtools-offline → all steps 3–6 work; zero external requests (fonts included).

## Expected outcomes

- Every gate passes with **zero** boundary violations (`grep`-equivalent: lint) and no leftover legacy classes on migrated paths.
- Behavior parity: every observable result in steps 3–6 matches v1 (FR-005, contract rule 7).
- Failure paths stay visible: seed-error banner, form validation messages, import errors, permission-denied notice all render via the new system with the same messages (FR-008).
- References: component catalog & theme mapping in [data-model.md](./data-model.md); boundary/gate rules in [contracts/design-layer.md](./contracts/design-layer.md); version/compat decisions in [research.md](./research.md).
