import MuiCheckbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";

/** Checkbox atom (Settings reminders toggle): controlled, disable-able,
 * label-associated (v1 `label htmlFor` + `input[type=checkbox]`). */
export function Checkbox(props: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}): React.ReactElement {
  return (
    <FormControlLabel
      control={
        <MuiCheckbox
          id={props.id}
          checked={props.checked}
          disabled={props.disabled}
          onChange={(event) => props.onChange(event.target.checked)}
        />
      }
      label={props.label}
    />
  );
}
