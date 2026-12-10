import MuiTextField from "@mui/material/TextField";

/** TextField atom (v1 `input` + `.field-label`): label binding, controlled
 * value, maxLength passthrough (60-char caps parity), and numeric mode with
 * bounds + aria-label (AdjustPlanControl, v1 raw `input[type=number]`).
 * Password mode wraps credential entry (003 FR-002): the input is masked and
 * carries `autocomplete="new-password"` so browsers never offer saved
 * credentials for the app-local personal key. */
export function TextField(props: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  maxLength?: number;
  placeholder?: string;
  name?: string;
  id?: string;
  type?: "text" | "number" | "password";
  min?: number;
  max?: number;
  inputAriaLabel?: string;
}): React.ReactElement {
  const isCredential = props.type === "password";
  return (
    <MuiTextField
      id={props.id}
      name={props.name}
      label={props.label}
      value={props.value}
      type={props.type}
      placeholder={props.placeholder}
      onChange={(event) => props.onChange(event.target.value)}
      slotProps={{
        htmlInput: {
          maxLength: props.maxLength,
          min: props.min,
          max: props.max,
          "aria-label": props.inputAriaLabel,
          ...(isCredential ? { autoComplete: "new-password" as const } : {}),
        },
      }}
      fullWidth
    />
  );
}
