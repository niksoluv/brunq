import { useEffect, useState } from "react";
import { Banner } from "./Banner";

const STORAGE_KEY = "brunq.device-notice.v1";

/**
 * First-run device-data warning (spec edge case §browser data): the user is
 * warned that data lives on the device, once, dismissible. Dismissal is a
 * per-browser convenience flag only.
 */
export function DeviceNotice(): React.ReactElement | null {
  const [show, setShow] = useState<boolean | null>(null);

  useEffect(() => {
    try {
      setShow(window.localStorage.getItem(STORAGE_KEY) !== "dismissed");
    } catch (error: unknown) {
      console.warn("Storage unavailable:", error);
      setShow(true);
    }
  }, []);

  const dismiss = (): void => {
    try {
      window.localStorage.setItem(STORAGE_KEY, "dismissed");
    } catch (error: unknown) {
      console.warn("Could not persist the dismissal:", error);
    }
    setShow(false);
  };

  if (show !== true) return null;
  return (
    <Banner kind="info">
      Your plants and history live only on this device — export a backup in
      Settings to keep them safe.{" "}
      <button type="button" className="btn" onClick={dismiss}>
        Got it
      </button>
    </Banner>
  );
}
