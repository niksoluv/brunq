import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import MuiButton from "@mui/material/Button";
import Toolbar from "@mui/material/Toolbar";
import MuiTypography from "@mui/material/Typography";
import { navigate } from "../../router";
import { ErrorBoundary } from "./ErrorBoundary";

// Bug fix (operator report, 2026-12-09): v1 sent "Plants" to the overview
// route (""); the missing hash was a latent v1 defect — the plant-list route
// existed at #/plants all along (see router.ts). Failing test added first.
const NAV_ITEMS: { label: string; hash: string }[] = [
  { label: "Today", hash: "" },
  { label: "Plants", hash: "/plants" },
  { label: "Add plant", hash: "/add" },
  { label: "Settings", hash: "/settings" },
];

export function Layout(props: {
  children: React.ReactNode;
  active: string;
}): React.ReactElement {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
      <AppBar position="static" component="header">
        <Toolbar sx={{ display: "block", py: 1 }}>
          <MuiTypography variant="h6" sx={{ mb: 1 }}>
            brunq · Plant Care
          </MuiTypography>
          <nav aria-label="Main navigation" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {NAV_ITEMS.map((item) => (
              <MuiButton
                key={item.label}
                color="inherit"
                size="small"
                aria-current={item.label === props.active ? "page" : undefined}
                onClick={() => navigate(item.hash)}
                sx={{ minWidth: 0 }}
              >
                {item.label}
              </MuiButton>
            ))}
          </nav>
        </Toolbar>
      </AppBar>
      <Container
        component="main"
        maxWidth="md"
        sx={{ flexGrow: 1, py: 2 }}
      >
        <ErrorBoundary>{props.children}</ErrorBoundary>
      </Container>
    </Box>
  );
}
