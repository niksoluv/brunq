/** Tiny hash router (no router dependency — plan research decision).
 *  Routes: #/overview (default), #/plants, #/add, #/plant/:id, #/settings. */
import { useLayoutEffect, useState } from "react";

export type Route =
  | { name: "overview" }
  | { name: "plants" }
  | { name: "add" }
  | { name: "settings" }
  | { name: "plant"; plantId: string };

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, "");
  if (path.startsWith("/plant/")) {
    try {
      return { name: "plant", plantId: decodeURIComponent(path.slice("/plant/".length)) };
    } catch {
      // Malformed external links are equivalent to an unknown route: keep the
      // app bootable without exposing or re-logging the attacker-controlled hash.
      return { name: "overview" };
    }
  }
  switch (path) {
    case "":
    case "/":
    case "/overview":
      return { name: "overview" };
    case "/plants":
      return { name: "plants" };
    case "/add":
      return { name: "add" };
    case "/settings":
      return { name: "settings" };
    default:
      return { name: "overview" };
  }
}

export function navigate(to: string): void {
  window.location.hash = to;
}

/** Subscribes to hashchange and returns the current route. */
export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useLayoutEffect(() => {
    const update = (): void => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", update);
    return (): void => window.removeEventListener("hashchange", update);
  }, []);
  return route;
}
