import React from "react";
import { Banner } from "./Banner";

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/** Renders the failure instead of swallowing it (constitution principle V). */
export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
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
        <div className="layout-main">
          <Banner kind="error">
            <p>Something went wrong while rendering.</p>
            <p className="muted">{this.state.error.message}</p>
            <button
              type="button"
              className="btn"
              onClick={() => {
                window.location.hash = "";
                window.location.reload();
              }}
            >
              Reload the app
            </button>
          </Banner>
        </div>
      );
    }
    return this.props.children;
  }
}
