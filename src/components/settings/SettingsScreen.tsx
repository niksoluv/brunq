import { useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { settingsRepository } from "../../data/repositories";
import {
  requestNotificationPermission,
  PermissionRequester,
} from "../../services/reminders";
import {
  downloadBackup,
  exportCollection,
  importBackup,
  validateBackupJson,
  type BackupDocument,
} from "../../data/export";
import { Banner } from "../shared/Banner";
import { ConfirmDialog } from "../shared/ConfirmDialog";

/** Inline import state machine: parse → confirm ×2 → execute. */
type ImportStage =
  | { step: "idle" }
  | { step: "confirm1"; document: BackupDocument; count: number; name: string }
  | { step: "confirm2"; document: BackupDocument; count: number; name: string };

/**
 * Settings (US2): explicit opt-in reminders toggle (FR-016). Denial is
 * visible and non-blocking — scheduling never depends on reminders.
 */
export function SettingsScreen(props: {
  permissionRequest?: PermissionRequester;
}): React.ReactElement {
  const settings = useLiveQuery(
    async () => settingsRepository.observe(),
    [],
    undefined,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [importStage, setImportStage] = useState<ImportStage>({ step: "idle" });
  const [backupNote, setBackupNote] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const busy = useRef(false);

  const onFilePicked = async (file: File): Promise<void> => {
    setImportError(null);
    const validation = validateBackupJson(await file.text());
    if (!validation.ok) {
      // Specific first error, nothing mutated (export-format rule 2).
      setImportError(`Backup not accepted: ${validation.error}`);
      return;
    }
    setImportStage({
      step: "confirm1",
      document: validation.document,
      count: validation.document.plants.length,
      name: file.name,
    });
  };

  const enabled = settings?.notificationsEnabled === true;

  const onToggle = async (checked: boolean): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    setNotice(null);
    try {
      if (!checked) {
        await settingsRepository.save({
          id: "settings",
          notificationsEnabled: false,
        });
        return;
      }
      const granted = await (props.permissionRequest ?? requestNotificationPermission)();
      if (granted) {
        await settingsRepository.save({
          id: "settings",
          notificationsEnabled: true,
        });
      } else {
        console.warn("Reminder permission unavailable — staying disabled.");
        setNotice(
          "Reminders unavailable — permission was denied or the platform " +
            "lacks notifications. The app keeps working without them.",
        );
      }
    } finally {
      busy.current = false;
    }
  };

  return (
    <>
      <h2 className="screen-title">Settings</h2>
      {notice !== null ? <Banner kind="warning">{notice}</Banner> : null}
      {settings === undefined ? (
        <p className="muted">Loading…</p>
      ) : (
        <div className="card">
          <div className="setting-row">
            <label
              className="field-label"
              htmlFor="reminders-toggle"
              style={{ margin: 0 }}
            >
              Reminders
            </label>
            <input
              id="reminders-toggle"
              type="checkbox"
              checked={enabled}
              disabled={busy.current}
              onChange={(event) => void onToggle(event.target.checked)}
            />
          </div>
          <p className="muted">
            One reminder when a task is due (opt-in). Reminders are a
            convenience — the schedule works without them.
          </p>
        </div>
      )}

      <br />
      <h3 className="group-heading">Backup &amp; restore</h3>
      <div className="card">
        <p className="muted">
          Your plants and history live only on this device. A backup file
          restores them on another device or a fresh browser.
        </p>
        <div className="row-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              void exportCollection()
                .then((document) => {
                  downloadBackup(document);
                  setBackupNote(
                    `Backup downloaded — ${document.plants.length} plant(s).`,
                  );
                })
                .catch((error: unknown) => {
                  console.error("Export failed:", error);
                  setBackupNote("Export failed — see the browser console.");
                });
            }}
          >
            Export backup
          </button>
        </div>
        {backupNote !== null ? <p className="muted">{backupNote}</p> : null}

        <div>
          <label className="field-label" htmlFor="import-file">
            Restore from backup file
          </label>
          <input
            id="import-file"
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file === undefined) return;
              void onFilePicked(file).catch((error: unknown) => {
                console.error("Backup file could not be read:", error);
                setImportError("Backup not accepted: the file could not be read.");
              });
            }}
          />
          <p className="muted">
            Restoring replaces your current collection and history.
          </p>
        </div>
        {importError !== null ? (
          <Banner kind="error">{importError}</Banner>
        ) : null}
      </div>

      <ConfirmDialog
        open={importStage.step === "confirm1"}
        title="Restore from backup?"
        message={
          importStage.step === "confirm1"
            ? `This replaces your current plants and history with the ${importStage.count} plant(s) from ${importStage.name}. Do you want to continue?`
            : ""
        }
        confirmLabel="Continue"
        onConfirm={() => {
          setImportStage((stage) => {
            if (stage.step !== "confirm1") return stage;
            return { step: "confirm2", document: stage.document, count: stage.count, name: stage.name };
          });
        }}
        onCancel={() => setImportStage({ step: "idle" })}
      />
      <ConfirmDialog
        open={importStage.step === "confirm2"}
        title="Are you sure? This cannot be undone."
        message={
          importStage.step === "confirm2"
            ? `All plants and history currently on this device will be replaced by the ${importStage.count} plant(s) from ${importStage.name}.`
            : ""
        }
        confirmLabel="Yes, restore"
        onConfirm={() => {
          if (importStage.step !== "confirm2") return;
          const document = importStage.document;
          void importBackup(document)
            .then((count) => {
              setImportError(null);
              setBackupNote(`Restored ${count} plant(s) from the backup.`);
            })
            .catch((error: unknown) => {
              console.error("Import failed:", error);
              setImportError(
                "Restore failed — nothing was changed. Check the backup file.",
              );
            })
            .finally(() => setImportStage({ step: "idle" }));
        }}
        onCancel={() => setImportStage({ step: "idle" })}
      />
    </>
  );
}
