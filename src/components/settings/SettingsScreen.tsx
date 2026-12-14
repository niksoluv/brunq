import { useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { settingsRepository } from "../../data/repositories";
import {
  requestNotificationPermission,
  PermissionRequester,
} from "../../services/reminders";
import {
  defaultEnrichmentService,
  EnrichmentGateError,
  type EnrichmentService,
} from "../../services/enrichment";
import { PerenualError } from "../../services/perenual";
import {
  downloadBackup,
  exportCollection,
  MAX_BACKUP_BYTES,
  importBackup,
  validateBackupJson,
  type BackupDocument,
} from "../../data/export";
import {
  Banner,
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  Stack,
  TextField,
  Typography,
} from "../../design";

/** Inline import state machine: parse → confirm ×2 → execute. */
type ImportStage =
  | { step: "idle" }
  | { step: "confirm1"; document: BackupDocument; count: number; name: string }
  | { step: "confirm2"; document: BackupDocument; count: number; name: string };

/**
 * Visible safe connect/validate/disable/remove outcome for the credential
 * controls (data-model.md §1; never renders or stores the raw provider text).
 */
function safeEnrichmentMessage(error: unknown): string {
  if (error instanceof PerenualError || error instanceof EnrichmentGateError) {
    return error.message;
  }
  return "Something went wrong connecting to Perenual. Try again.";
}

/**
 * Settings (US2): explicit opt-in reminders toggle (FR-016). Denial is
 * visible and non-blocking — scheduling never depends on reminders.
 * US1 (003): masked personal Perenual credential with validate-before-save,
 * disable, and independent removal (FR-001..003, FR-019) through the narrow
 * settings patches so enrichment fields can never be erased by the reminder
 * toggle.
 */
export function SettingsScreen(props: {
  permissionRequest?: PermissionRequester;
  enrichment?: EnrichmentService;
}): React.ReactElement {
  const settings = useLiveQuery(
    async () => settingsRepository.observe(),
    [],
    undefined,
  );
  const perenual = props.enrichment ?? defaultEnrichmentService();
  const [notice, setNotice] = useState<string | null>(null);
  const [importStage, setImportStage] = useState<ImportStage>({ step: "idle" });
  const [backupNote, setBackupNote] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [credential, setCredential] = useState("");
  const [validating, setValidating] = useState(false);
  const [enrichError, setEnrichError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const busy = useRef(false);

  const onFilePicked = async (file: File): Promise<void> => {
    setImportError(null);
    // Reject before allocating the file text or parsing JSON. Validation still
    // runs before either confirmation or any storage mutation.
    if (file.size > MAX_BACKUP_BYTES) {
      setImportError("Backup not accepted: the file exceeds the 10 MiB size limit.");
      return;
    }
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
        // Narrow patch: a reminder change can never drop enrichment fields.
        await settingsRepository.update({ notificationsEnabled: false });
        return;
      }
      const granted = await (props.permissionRequest ?? requestNotificationPermission)();
      if (granted) {
        await settingsRepository.update({ notificationsEnabled: true });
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

  // Validate BEFORE any replacement: a failed first connect and a failed
  // replacement both leave the prior credential/enabled state untouched,
  // because the service only writes after a successful validation.
  const onConnect = async (): Promise<void> => {
    if (validating) return;
    setEnrichError(null);
    setValidating(true);
    try {
      await perenual.connectPerenual(credential);
      // The entered value is never echoed back after saving.
      setCredential("");
    } catch (error: unknown) {
      setEnrichError(safeEnrichmentMessage(error));
    } finally {
      setValidating(false);
    }
  };

  const onDisable = async (): Promise<void> => {
    if (validating) return;
    setEnrichError(null);
    try {
      await perenual.disablePerenual();
    } catch (error: unknown) {
      setEnrichError(safeEnrichmentMessage(error));
    }
  };

  const onRemoveCredential = async (): Promise<void> => {
    if (validating) return;
    setEnrichError(null);
    try {
      await perenual.removePerenualCredential();
      setCredential("");
    } catch (error: unknown) {
      setEnrichError(safeEnrichmentMessage(error));
    }
  };

  const hasCredential = settings?.enrichmentApiKey !== undefined;
  const enrichmentOn = settings?.enrichmentEnabled === true;
  const blockedStatus = settings?.enrichmentStatus;

  /**
   * Visible, specific texts for the persisted blocked outcomes
   * (data-model.md §1 invalid/forbidden/quota); bundled advice and cached
   * content stay independent of the block (US2).
   */
  const blockedText: string | undefined =
    blockedStatus === "invalid"
      ? "Perenual reports the credential is invalid — reconnect to restore enrichment."
      : blockedStatus === "forbidden"
        ? "Perenual denied access — the plan may not include this content. Check your plan, then reconnect."
        : blockedStatus === "quota"
          ? "The Perenual quota is used up — reconnect to try again after the quota resets."
          : undefined;

  /**
   * Explicit reconnect (US2): clears the block by validating again. An empty
   * input re-validates the SAVED credential; typed input is a replacement
   * (validate-before-save rules still apply).
   */
  const onReconnect = async (): Promise<void> => {
    if (validating) return;
    setEnrichError(null);
    setValidating(true);
    try {
      const target =
        credential.length > 0 ? credential : (settings?.enrichmentApiKey ?? "");
      await perenual.connectPerenual(target);
      setCredential("");
    } catch (error: unknown) {
      setEnrichError(safeEnrichmentMessage(error));
    } finally {
      setValidating(false);
    }
  };

  return (
    <>
      <Typography variant="screenTitle">Settings</Typography>
      {notice !== null ? <Banner kind="warning">{notice}</Banner> : null}
      {settings === undefined ? (
        <Typography variant="muted">Loading…</Typography>
      ) : (
        <Card>
          <Stack gap={1.5} justify="space-between" wrap>
            <Checkbox
              id="reminders-toggle"
              label="Reminders"
              checked={enabled}
              disabled={busy.current}
              onChange={(checked) => void onToggle(checked)}
            />
          </Stack>
          <Typography variant="muted">
            One reminder when a task is due (opt-in). Reminders are a
            convenience — the schedule works without them.
          </Typography>
        </Card>
      )}

      <div style={{ marginTop: 16 }}>
        <Typography variant="groupHeading">Perenual enrichment</Typography>
      </div>
      <Card>
        {validating ? (
          <Typography>Validating credential…</Typography>
        ) : blockedText !== undefined ? (
          <Typography>{blockedText}</Typography>
        ) : enrichmentOn ? (
          <Typography>Perenual connected — enrichment is on.</Typography>
        ) : hasCredential ? (
          <Typography>
            Enrichment is off — your credential and cached content stay on
            this device.
          </Typography>
        ) : (
          <Typography variant="muted">
            Enter your personal Perenual API key to enable plant enrichment.
            It is stored only on this device.
          </Typography>
        )}
        {enrichError !== null ? <Banner kind="error">{enrichError}</Banner> : null}
        <Stack gap={1}>
          {/* Masked entry (FR-002): password field, and a saved key is
              never read back into it — the value only ever holds new input. */}
          <TextField
            id="perenual-credential"
            label="Perenual API key"
            type="password"
            value={credential}
            onChange={setCredential}
            placeholder="Paste your personal key"
          />
          <Stack gap={1} wrap>
            <Button
              variant="primary"
              disabled={validating}
              onClick={() => {
                void onConnect();
              }}
            >
              Connect Perenual
            </Button>
            {blockedText !== undefined ? (
              <Button
                variant="primary"
                disabled={validating}
                onClick={() => {
                  void onReconnect();
                }}
              >
                Reconnect
              </Button>
            ) : null}
            {enrichmentOn ? (
              <Button
                disabled={validating}
                onClick={() => {
                  void onDisable();
                }}
              >
                Turn off enrichment
              </Button>
            ) : null}
            {hasCredential ? (
              <Button
                disabled={validating}
                onClick={() => {
                  void onRemoveCredential();
                }}
              >
                Remove credential
              </Button>
            ) : null}
          </Stack>
        </Stack>
        <Typography variant="muted">
          Cached Perenual content stays readable while enrichment is off or
          the credential is removed. Only species names and identifiers are
          ever sent to Perenual.
        </Typography>
      </Card>

      <div style={{ marginTop: 16 }}>
        <Typography variant="groupHeading">
          Backup &amp; restore
        </Typography>
      </div>
      <Card>
        <Typography variant="muted">
          Your plants and history live only on this device. A backup file
          restores them on another device or a fresh browser.
        </Typography>
        <Stack gap={1}>
          <Button
            variant="primary"
            onClick={() => {
              void exportCollection()
                .then((document) => {
                  downloadBackup(document);
                  setBackupNote(
                    `Backup downloaded — ${document.plants.length} plant(s).`,
                  );
                })
                .catch(() => {
                  console.error("Backup export failed.");
                  setBackupNote("Export failed — no backup was downloaded. Try again.");
                });
            }}
          >
            Export backup
          </Button>
        </Stack>
        {backupNote !== null ? (
          <Typography variant="muted">{backupNote}</Typography>
        ) : null}

        <div style={{ marginTop: 16 }}>
          <Typography
            component="label"
            htmlFor="import-file"
            variant="muted"
          >
            Restore from backup file
          </Typography>
          <input
            id="import-file"
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file === undefined) return;
              void onFilePicked(file).catch(() => {
                console.error("Backup file could not be read.");
                setImportError("Backup not accepted: the file could not be read.");
              });
            }}
          />
          <Typography variant="muted">
            Restoring replaces your current collection and history.
          </Typography>
        </div>
        {importError !== null ? (
          <Banner kind="error">{importError}</Banner>
        ) : null}
      </Card>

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
            .catch(() => {
              console.error("Backup import failed.");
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
