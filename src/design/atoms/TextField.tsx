import MuiTextField from "@mui/material/TextField";

/** TextField atom (v1 `input` + `.field-label`): label binding, controlled
 * value, maxLength passthrough (60-char caps parity). */
export function TextField(props: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  maxLength?: number;
  placeholder?: string;
  name?: string;
  id?: string;
}): React.ReactElement {
  return (
    <MuiTextField
      id={props.id}
      name={props.name}
      label={props.label}
      value={props.value}
      placeholder={props.placeholder}
      onChange={(event) => props.onChange(event.target.value)}
      slotProps={{ htmlInput: { maxLength: props.maxLength } }}
      fullWidth
    />
  );
}
