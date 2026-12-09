import React from "react";
import { ErrorBoundary } from "./ErrorBoundary";
import { navigate } from "../../router";

const NAV_ITEMS: { label: string; hash: string }[] = [
  { label: "Today", hash: "" },
  { label: "Plants", hash: "" },
  { label: "Add plant", hash: "/add" },
  { label: "Settings", hash: "/settings" },
];

export function Layout(props: {
  children: React.ReactNode;
  active: string;
}): React.ReactElement {
  return (
    <>
      <header className="layout-header">
        <h1>brunq · Plant Care</h1>
        <nav className="layout-nav" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.label}
              type="button"
              aria-current={item.label === props.active ? "page" : undefined}
              onClick={() => navigate(item.hash)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>
      <ErrorBoundary>
        <main className="layout-main">{props.children}</main>
      </ErrorBoundary>
    </>
  );
}
