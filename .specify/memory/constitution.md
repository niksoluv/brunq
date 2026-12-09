<!--
SYNC IMPACT REPORT
- Version change: (unratified template) → 1.0.0
- Modified principles: none renamed; all five principles filled in from
  template placeholders
- Added sections: Quality Standards; Development Workflow; Governance (concrete text)
- Removed sections: none
- Follow-up TODOs: none. Product vision and technology stack are intentionally
  not fixed here; they are pinned per-feature by /speckit-specify and
  /speckit-plan.
-->

# brunq2.0 Constitution

## Core Principles

### I. Spec-Driven Development

Every feature MUST begin as a written specification and plan, produced through
the Spec Kit workflow (`/speckit-specify`, `/speckit-plan`, `/speckit-tasks`)
before implementation starts. No production code is written without a spec,
plan, and task breakdown in `.specify/` or `specs/`. Rationale: this project
is built conversationally with an AI agent; written specs are the only durable
record of intent and the baseline for later convergence and review.

### II. Test-First (NON-NEGOTIABLE)

TDD is mandatory: tests written → reviewed → fail → then implement. The
Red-Green-Refactor cycle is strictly enforced for every feature and bug fix.
A bug report is invalid without a failing test that reproduces it. Rationale:
automated tests are the enforceable contract between the spec and the code,
and the only practical code review channel for agent-written code.

### III. Simplicity (YAGNI)

Start with the smallest implementation that satisfies the current spec;
build the simplest thing that works.

- No speculative abstraction, no "for future" options, no unused parameters.
- Complexity in a plan MUST be justified in writing (why simpler is not enough).
- Fewer than 3 projects/packages preferred; additional structure needs
  documented justification.
- Frameworks/dependencies used only when hand-rolling is measurably harder.

Rationale: simplicity is checked in review (`/speckit-analyze`); unjustified
complexity is rejected at that gate.

### IV. Modular by Contract

Features are built as units behind an explicit contract (public API, schema,
protocol, or interface) that other modules depend on and that can be tested
independently. Integration tests are required for: new contracts, contract
changes, cross-module communication, and shared schemas. No module reaches
around another's contract to touch its internals. Rationale: independent
testability is what makes AI-generated units safely composable.

### V. Observable Failures

Failures MUST be surfaced, never swallowed. Every error path reaches the user
as a visible, specific message (or exception); every non-trivial flow writes
structured, actionable events (what happened, what identity/object was
operated on, what to check next). No silent exception handlers outside paths
where the failure is explicitly expected and logged. Rationale: this project
is developed and observed by one operator; anything that fails silently
becomes an undocumented landmine.

## Quality Standards

- Language and framework choices are made per feature in the implementation
  plan and recorded there; the constitution is stack-neutral by design.
- Every new dependency MUST be named in the plan with the problem it solves.
- Warnings are treated as errors in builds for first-party code where the
  toolchain supports it.
- User-facing text (labels, errors, empty states) is part of the definition
  of done for a feature, not an afterthought.
- Secrets, tokens, and local paths never enter specs, plans, tasks, commits,
  logs, or test fixtures.

## Development Workflow

Standard flow for any tracked feature:

1. `/speckit-constitution` — only when principles change (not per feature).
2. `/speckit-specify` — baseline specification; ambiguity then handled by
   `/speckit-clarify` before planning.
3. `/speckit-plan` — technical design, stack decisions, artifact structure.
4. Optional `/speckit-checklist` for risky/unclear areas.
5. `/speckit-tasks` — actionable, ordered task list with dependencies.
6. `/speckit-analyze` — cross-artifact consistency check before coding.
7. `/speckit-implement` — execute tasks in order, per the tasks list.
8. `/speckit-converge` — assess the implemented codebase and append any
   remaining work as tasks.

Quality gates: no task marked complete with failing tests; no merge/commit
with unexplained bracket TODOs, placeholder text, or skipped test scope; the
gates above are re-run after any change to Constitution-governed behavior.

## Governance

- This constitution supersedes all other development practices for this
  repository. Any conflict between a spec, plan, code comment, or habit and
  this document is resolved in favor of the constitution, or the constitution
  is amended first.
- Amendments: proposed in conversation, then applied by editing this file
  with an updated `SYNC IMPACT REPORT` and a SemVer bump — MAJOR for
  principle removal/redefinition, MINOR for a new principle or materially
  expanded guidance, PATCH for clarifications and wording.
- Compliance review: `/speckit-analyze` and post-implementation review MUST
  verify features against the Core Principles; violations block completion.
- Runtime development guidance lives in specs and plans, not here; this
  document defines only the stable, slow-changing rules.

**Version**: 1.0.0 | **Ratified**: 2026-12-08 | **Last Amended**: 2026-12-08
