import React from "react";
import { Banner } from "../molecules/Banner";
import { Button } from "../atoms/Button";

interface ErrorBoundaryState {
  error: Error | null;
}

/** Renders the failure instead of swallowing it (constitution principle V).
 * Moved into the design layer with Layout (analysis C1 resolution): it is a
 * structural organism and its fallback is a design concern. */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error): void {
    // Structured console signal for devtools; user still sees the banner.
    console.error("Unhandled UI error:", error);
  }

  render(): React.ReactNode {
    if (this.state.error !== null) {
      return (
        <Banner kind="error">
          <p style={{ margin: 0 }}>Something went wrong while rendering.</p>
          <p style={{ margin: 0 }}>{this.state.error.message}</p>
          <Button
            onClick={() => {
              window.location.hash = "";
              window.location.reload();
            }}
          >
            Reload the app
          </Button>
        </Banner>
      );
    }
    return this.props.children;
  }
}
