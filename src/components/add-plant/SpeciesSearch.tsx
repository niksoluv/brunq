import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { speciesRepository, type SpeciesRow } from "../../data/repositories";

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

  return (
    <div>
      <label className="field-label" htmlFor="species-search">
        Search species
      </label>
      <input
        id="species-search"
        type="search"
        value={query}
        placeholder="e.g. monstera"
        autoComplete="off"
        onChange={(event) => setQuery(event.target.value)}
      />
      {results.length > 0 ? (
        <ul className="search-results" role="listbox" aria-label="Species suggestions">
          {results.map((match) => (
            <li
              key={match.species.id}
              role="option"
              aria-selected="false"
              onClick={() => {
                props.onSelect(match.species);
                setQuery("");
              }}
            >
              <strong>{match.species.commonName}</strong>
              <span className="muted"> — {match.species.botanicalName}</span>
            </li>
          ))}
        </ul>
      ) : debounced.length > 0 ? (
        <p className="muted">No matching species found.</p>
      ) : null}
    </div>
  );
}

export default SpeciesSearch;
