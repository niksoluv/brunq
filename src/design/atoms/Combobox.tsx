import Autocomplete from "@mui/material/Autocomplete";
import MuiTextField from "@mui/material/TextField";
import { useState } from "react";

export interface ComboboxOption {
  id: string;
  /** Common display name — the v1 strong text. */
  primary: string;
  /** Botanical name — v1 muted " — secondary" suffix when present. */
  secondary?: string;
  /** Optional provenance line rendered in the option list only (e.g.
   *  "Bundled catalog", "Perenual external species") — 003 FR-013/FR-014. */
  originLabel?: string;
  /** True when the screen flags the option as a likely bundled duplicate;
   *  rendered as visible text so identity is never implicit. */
  duplicate?: boolean;
}

export interface ComboboxProps {
  label: string;
  /** Uncontrolled: the screen subscribes via onQueryChange for its live search. */
  options: ComboboxOption[];
  onQueryChange?: (next: string) => void;
  /** Fires with the picked option. Selecting auto-clears (v1 parity). */
  onPick: (picked: ComboboxOption | null) => void;
}

/** Combobox atom (Clarifications Q2: library-standard combobox; result-set
 * parity stays in `SpeciesSearch`). The repository already filters, so MUI's
 * internal filtering is disabled — deterministic parity with v1 results. */
export function Combobox(props: ComboboxProps): React.ReactElement {
  const [text, setText] = useState("");
  return (
    <Autocomplete<
      ComboboxOption,
      false,
      true,
      false,
      "div",
      string
    >
      options={props.options}
      getOptionKey={(option) => option.id}
      getOptionValue={(option) => option.id}
      getOptionLabel={(option) =>
        option.secondary === undefined
          ? option.primary
          : `${option.primary} — ${option.secondary}`
      }
      renderOption={(itemProps, option) => (
        <li {...itemProps} key={option.id}>
          {option.primary}
          {option.secondary !== undefined ? (
            <span style={{ opacity: 0.7 }}> — {option.secondary}</span>
          ) : null}
          {option.originLabel !== undefined ? (
            <span style={{ opacity: 0.6, marginInlineStart: 6 }}>
              {option.originLabel}
            </span>
          ) : null}
          {option.duplicate === true ? (
            <span style={{ opacity: 0.7, marginInlineStart: 6 }}>
              Likely duplicate — already in your catalog
            </span>
          ) : null}
        </li>
      )}
      // v1 keeps the repository search source of truth: no client re-filter,
      // no library typeahead completion (queries reach the repo verbatim).
      filterOptions={(x) => x}
      autoHighlight
      openOnFocus
      blurOnSelect
      disableClearable
      onChange={(_event, picked) => {
        if (typeof picked === "string") {
          const option = props.options.find((candidate) => candidate.id === picked);
          props.onPick(option ?? null);
        } else {
          props.onPick(null);
        }
      }}
      onInputChange={(_event, next, reason) => {
        // Internally controlled: input text always mirrors the library's
        // standard combobox behavior (picked label stays after selecting,
        // clarification Q2). Only real input reasons reach the screen's
        // search (debounced repository query).
        setText(next);
        if (reason === "input") props.onQueryChange?.(next);
      }}
      inputValue={text}
      // No selected value is retained: the picked species moves into the
      // form below, and the search resets empty (v1 parity).
      value={undefined}
      renderInput={(params) => (
        <MuiTextField
          {...params}
          label={props.label}
          placeholder="e.g. monstera"
        />
      )}
      sx={{ mb: 1.5 }}
    />
  );
}
