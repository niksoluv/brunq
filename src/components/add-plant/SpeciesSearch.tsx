import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { speciesRepository, type SpeciesRow } from "../../data/repositories";
import { Combobox, type ComboboxOption } from "../../design";

function SpeciesSearch(props: {
  onSelect: (species: SpeciesRow) => void;
}): React.ReactElement {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 150);
    return (): void => clearTimeout(timer);
  }, [query]);

  const results = useLiveQuery(
    async () => (debounced.length === 0 ? [] : speciesRepository.search(debounced)),
    [debounced],
    [],
  );

  const options: ComboboxOption[] = (results ?? []).map((match) => ({
    id: match.species.id,
    primary: match.species.commonName,
    secondary: match.species.botanicalName,
  }));

  const pick = (picked: ComboboxOption | null): void => {
    if (picked === null) return;
    const row = (results ?? []).find((m) => m.species.id === picked.id)?.species;
    if (row === undefined) return;
    props.onSelect(row);
    setQuery("");
  };

  return (
    <Combobox
      label="Search species"
      options={options}
      onQueryChange={setQuery}
      onPick={pick}
    />
  );
}

export default SpeciesSearch;
