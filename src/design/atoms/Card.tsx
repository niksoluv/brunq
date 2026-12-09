import MUICard from "@mui/material/Card";
import MUICardContent from "@mui/material/CardContent";

/** Card atom (v1 `.card` block): bordered surface with the theme elevation.
 * Content padding is applied by the content slot wrapper (v1 `--space-4`). */
export function Card(props: { children: React.ReactNode }): React.ReactElement {
  return (
    <MUICard variant="outlined" sx={{ mb: 1.5 }}>
      <MUICardContent>{props.children}</MUICardContent>
    </MUICard>
  );
}
