"use client";

import {
  AlertTriangle,
  Check,
  Clipboard,
  Code2,
  Download,
  GitBranch,
  LockKeyhole,
  RefreshCcw,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import {
  Fragment,
  type ChangeEvent,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react";
import { AppShell } from "@/components/layout/app-shell";
import {
  applyDnaTargetState,
  createPromptDNA,
  listPopulatedDnaStateTargets,
  readDnaTargetState,
  restorePromptDNA,
  serializePromptDNA,
  type CreatureSubjectDNA,
  type DnaAddress,
  type DnaStateTargetDescriptor,
  type HumanSubjectDNA,
  type MutationResult,
  type PromptDNA,
  type VehicleDNA,
} from "../../../packages/prompt-dna/src";
import {
  type PersistedWorkspaceVariation,
  type PromptDnaWorkspacePersistence,
  openIndexedDbPromptDnaWorkspacePersistence,
} from "./prompt-dna-workspace-persistence";
import {
  EDITABLE_DNA_FIELDS,
  acceptPositiveReframing,
  addGlobalExclusion,
  buildWorkspaceDna,
  derivePromptDnaWorkspace,
  getEditableFieldValue,
  getFieldState,
  removeExclusion,
  setFieldDirectiveState,
  setFieldExcluded,
  updateEditableField,
  type EditableDnaField,
} from "./prompt-dna-workspace-service";
import styles from "./prompt-dna-workspace.module.css";

type PersistenceStatus =
  | "loading"
  | "ready"
  | "saving"
  | "saved"
  | "error";

interface PromptDnaWorkspaceProps {
  initialDna?: PromptDNA;
  persistence?: PromptDnaWorkspacePersistence;
}

export function PromptDnaWorkspace({
  initialDna,
  persistence,
}: PromptDnaWorkspaceProps) {
  const [dna, setDna] = useState<PromptDNA>(
    () => initialDna ?? createPromptDNA(),
  );
  const [roughInput, setRoughInput] = useState(
    () => initialDna?.originalPrompt ?? "",
  );
  const [activePersistence, setActivePersistence] =
    useState<PromptDnaWorkspacePersistence | null>(persistence ?? null);
  const [persistenceStatus, setPersistenceStatus] =
    useState<PersistenceStatus>("loading");
  const [hydrated, setHydrated] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [transferMode, setTransferMode] = useState<
    "import" | "export" | null
  >(null);
  const [transferText, setTransferText] = useState("");
  const [exclusionText, setExclusionText] = useState("");
  const [variations, setVariations] = useState<
    PersistedWorkspaceVariation[]
  >([]);
  const [variationBusy, setVariationBusy] = useState(false);
  const deferredDna = useDeferredValue(dna);
  const derivation = useMemo(
    () => derivePromptDnaWorkspace(deferredDna),
    [deferredDna],
  );

  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      try {
        const source =
          persistence ??
          (await openIndexedDbPromptDnaWorkspacePersistence());
        if (cancelled) return;
        setActivePersistence(source);
        if (!initialDna) {
          const restored = await source.load();
          if (cancelled) return;
          if (restored) {
            setDna(restored);
            setRoughInput(restored.originalPrompt);
          }
        }
        setHydrated(true);
        setPersistenceStatus("ready");
      } catch (error) {
        if (cancelled) return;
        setPersistenceStatus("error");
        setMessage(errorMessage(error));
      }
    }
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [initialDna, persistence]);

  useEffect(() => {
    if (
      !activePersistence ||
      !hydrated
    ) {
      return;
    }
    const timeout = window.setTimeout(() => {
      setPersistenceStatus("saving");
      void activePersistence
        .save(dna)
        .then(() => setPersistenceStatus("saved"))
        .catch((error: unknown) => {
          setPersistenceStatus("error");
          setMessage(errorMessage(error));
        });
    }, 220);
    return () => window.clearTimeout(timeout);
  }, [activePersistence, dna, hydrated]);

  const applyMutation = (result: MutationResult) => {
    if (!result.applied) {
      setMessage(
        result.issues.map((issue) => issue.message).join(" ") ||
          "The DNA change could not be applied.",
      );
      return;
    }
    setMessage(null);
    setDna(result.dna);
  };

  const buildDna = () => {
    if (!roughInput.trim()) {
      setMessage("Enter a rough image brief before building Prompt DNA.");
      return;
    }
    setVariations([]);
    setDna(buildWorkspaceDna(roughInput));
    setMessage(null);
  };

  const openExport = () => {
    setTransferText(serializePromptDNA(dna));
    setTransferMode("export");
  };

  const importDna = () => {
    try {
      const imported = restorePromptDNA(transferText);
      setDna(imported);
      setRoughInput(imported.originalPrompt);
      setVariations([]);
      setTransferMode(null);
      setMessage("Prompt DNA imported and validated.");
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };

  const generateVariations = async () => {
    if (!activePersistence || !derivation.composition) return;
    setVariationBusy(true);
    setMessage(null);
    try {
      const generated =
        await activePersistence.generateDefaultVariations(dna);
      setVariations(generated);
      setMessage(
        "Five branches were saved to history. The active parent was preserved.",
      );
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setVariationBusy(false);
    }
  };

  const acceptReframe = (
    record: (typeof derivation.positiveReframing.records)[number],
  ) => {
    applyMutation(acceptPositiveReframing(dna, record));
  };

  return (
    <AppShell activeArea="Prompt DNA">
      <main className={styles.workspace}>
        <header className={styles.header}>
          <div>
            <div className={styles.titleLine}>
              <Code2 aria-hidden="true" size={22} />
              <h1>Prompt DNA</h1>
            </div>
            <p>
              Build, inspect, and branch the structured source behind the clean
              render prompt.
            </p>
          </div>
          <div className={styles.headerActions}>
            <PersistenceBadge status={persistenceStatus} />
            <button
              className={styles.secondaryButton}
              onClick={() => {
                setTransferText("");
                setTransferMode("import");
              }}
              type="button"
            >
              <Upload aria-hidden="true" size={15} />
              Import
            </button>
            <button
              className={styles.secondaryButton}
              onClick={openExport}
              type="button"
            >
              <Download aria-hidden="true" size={15} />
              Export
            </button>
          </div>
        </header>

        {message ? (
          <div className={styles.message} role="status">
            {message}
          </div>
        ) : null}

        <section
          aria-labelledby="rough-brief-heading"
          className={styles.briefBuilder}
        >
          <div className={styles.sectionHeading}>
            <div>
              <h2 id="rough-brief-heading">Start with a rough brief</h2>
              <p>
                The source stays untouched. Building creates a new valid,
                provider-neutral DNA document.
              </p>
            </div>
            <button
              className={styles.primaryButton}
              onClick={buildDna}
              type="button"
            >
              <Sparkles aria-hidden="true" size={16} />
              Build DNA
            </button>
          </div>
          <textarea
            aria-label="Rough image brief"
            className={styles.roughInput}
            onChange={(event) => setRoughInput(event.target.value)}
            placeholder="A wide cinematic portrait of a modified sports car beneath rain-lit city signs…"
            rows={3}
            value={roughInput}
          />
          {dna.originalPrompt ? (
            <p className={styles.originalEvidence}>
              <strong>Original evidence:</strong> {dna.originalPrompt}
            </p>
          ) : null}
        </section>

        <div className={styles.mainGrid}>
          <section
            aria-labelledby="dna-fields-heading"
            className={styles.editorPanel}
          >
            <div className={styles.sectionHeading}>
              <div>
                <h2 id="dna-fields-heading">Editable DNA fields</h2>
                <p>
                  Every field exposes lock, change, exclusion, and
                  randomization state.
                </p>
              </div>
            </div>
            <div className={styles.fieldGroups}>
              {(["Goal", "Environment", "Camera", "Lighting"] as const).map(
                (section) => (
                  <fieldset className={styles.fieldGroup} key={section}>
                    <legend>{section}</legend>
                    {EDITABLE_DNA_FIELDS.filter(
                      (field) => field.section === section,
                    ).map((field) => (
                      <DnaFieldEditor
                        dna={dna}
                        field={field}
                        key={field.key}
                        onMutation={applyMutation}
                      />
                    ))}
                  </fieldset>
                ),
              )}
            </div>
          </section>

          <section
            aria-labelledby="clean-prompt-heading"
            className={styles.outputPanel}
          >
            <div className={styles.sectionHeading}>
              <div>
                <h2 id="clean-prompt-heading">Active clean prompt</h2>
                <p>
                  Recomputed from DNA only. Notes and lint messages are never
                  included.
                </p>
              </div>
              <button
                aria-label="Copy clean prompt"
                className={styles.iconButton}
                disabled={!derivation.cleanPrompt}
                onClick={() => {
                  void copyText(derivation.cleanPrompt).then((copied) =>
                    setMessage(
                      copied
                        ? "Clean prompt copied."
                        : "Clipboard access is unavailable.",
                    ),
                  );
                }}
                title="Copy clean prompt"
                type="button"
              >
                <Clipboard aria-hidden="true" size={16} />
              </button>
            </div>
            <div
              aria-label="Composed clean render prompt"
              aria-live="polite"
              className={styles.cleanPrompt}
              data-empty={!derivation.cleanPrompt}
              role="region"
            >
              {derivation.cleanPrompt ||
                "Build or import valid Prompt DNA to compose a clean prompt."}
            </div>
            <QualitySummary derivation={derivation} />
          </section>
        </div>

        <DnaStateMatrix dna={dna} onMutation={applyMutation} />

        <SubjectSummary dna={dna} />

        <section
          aria-labelledby="constraints-heading"
          className={styles.constraintSection}
        >
          <div className={styles.sectionHeading}>
            <div>
              <h2 id="constraints-heading">Constraints and lint</h2>
              <p>
                Compatibility, policy, and completeness feedback remains
                reviewable beside the structured document.
              </p>
            </div>
          </div>
          <div className={styles.constraintGrid}>
            <IssueList derivation={derivation} />
            <ExclusionEditor
              dna={dna}
              exclusionText={exclusionText}
              onExclusionTextChange={setExclusionText}
              onMutation={applyMutation}
              onSubmitted={() => setExclusionText("")}
            />
            <PositiveReframingPanel
              acceptedIds={new Set(
                dna.positiveReframing
                  .filter((record) => record.status === "accepted")
                  .map((record) => record.id),
              )}
              records={derivation.positiveReframing.records}
              onAccept={acceptReframe}
            />
          </div>
        </section>

        <section
          aria-labelledby="variations-heading"
          className={styles.variationSection}
        >
          <div className={styles.sectionHeading}>
            <div>
              <h2 id="variations-heading">Five default branches</h2>
              <p>
                Cinematic, Editorial, Camera, Lighting, and Creative branch
                from one saved parent while preserving every lock.
              </p>
            </div>
            <button
              className={styles.primaryButton}
              disabled={
                variationBusy ||
                !activePersistence ||
                !derivation.composition
              }
              onClick={() => void generateVariations()}
              type="button"
            >
              <GitBranch aria-hidden="true" size={16} />
              {variationBusy ? "Branching…" : "Create five variations"}
            </button>
          </div>
          {variations.length > 0 ? (
            <div className={styles.variationGrid}>
              {variations.map(({ variation, history }) => (
                <article
                  className={styles.variationCard}
                  key={history.storageId}
                >
                  <div>
                    <span>{history.versionId}</span>
                    <h3>{variation.branchName}</h3>
                  </div>
                  <p>
                    Changed {variation.changed.map(formatAddress).join(", ")}
                  </p>
                  <dl>
                    <div>
                      <dt>Parent</dt>
                      <dd>{history.parentVersionId}</dd>
                    </div>
                    <div>
                      <dt>Preserved</dt>
                      <dd>{variation.preserved.length}</dd>
                    </div>
                    <div>
                      <dt>Locks</dt>
                      <dd>{variation.locked.length}</dd>
                    </div>
                  </dl>
                  <p className={styles.variationPrompt}>
                    {history.cleanRenderPrompt}
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <p className={styles.emptyState}>
              Branches appear here after the active DNA composes without a
              blocking validation or compatibility issue.
            </p>
          )}
        </section>
      </main>

      {transferMode ? (
        <TransferDialog
          mode={transferMode}
          onClose={() => setTransferMode(null)}
          onImport={importDna}
          onTextChange={setTransferText}
          text={transferText}
        />
      ) : null}
    </AppShell>
  );
}

function DnaFieldEditor({
  dna,
  field,
  onMutation,
}: {
  dna: PromptDNA;
  field: EditableDnaField;
  onMutation: (result: MutationResult) => void;
}) {
  const state = getFieldState(dna, field.key);
  const value = getEditableFieldValue(dna, field.key);
  const inputId = `prompt-dna-field-${field.key}`;
  const inputProps = {
    id: inputId,
    onChange: (
      event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => onMutation(updateEditableField(dna, field.key, event.target.value)),
    value,
  };

  return (
    <div className={styles.fieldEditor} data-locked={state.lock}>
      <div className={styles.fieldLabel}>
        <label htmlFor={inputId}>{field.label}</label>
        <FieldStateSummary state={state} />
      </div>
      {field.multiline ? (
        <textarea {...inputProps} rows={2} />
      ) : (
        <input {...inputProps} type="text" />
      )}
      <div className={styles.fieldControls}>
        <label>
          <span>Lock</span>
          <select
            aria-label={`${field.label} lock state`}
            onChange={(event) =>
              onMutation(
                setFieldDirectiveState(dna, field.key, {
                  lock: event.target.value as
                    | "none"
                    | "approximate"
                    | "exact",
                }),
              )
            }
            value={state.lock}
          >
            <option value="none">None</option>
            <option value="approximate">Approximate</option>
            <option value="exact">Exact</option>
          </select>
        </label>
        <label>
          <span>Change</span>
          <select
            aria-label={`${field.label} change state`}
            onChange={(event) =>
              onMutation(
                setFieldDirectiveState(dna, field.key, {
                  change: event.target.value as
                    | "preserve"
                    | "flexible"
                    | "regenerate",
                }),
              )
            }
            value={state.change}
          >
            <option value="preserve">Preserve</option>
            <option value="flexible">Flexible</option>
            <option value="regenerate">Regenerate</option>
          </select>
        </label>
        <label>
          <span>Randomize</span>
          <select
            aria-label={`${field.label} randomization state`}
            onChange={(event) =>
              onMutation(
                setFieldDirectiveState(dna, field.key, {
                  randomization: event.target.value as
                    | "disabled"
                    | "allowed"
                    | "required",
                }),
              )
            }
            value={state.randomization}
          >
            <option value="disabled">Off</option>
            <option value="allowed">Allowed</option>
            <option value="required">Required</option>
          </select>
        </label>
        <label className={styles.excludeToggle}>
          <input
            aria-label={`Exclude ${field.label}`}
            checked={state.excluded}
            onChange={(event) =>
              onMutation(
                setFieldExcluded(dna, field.key, event.target.checked),
              )
            }
            type="checkbox"
          />
          <span>Exclude</span>
        </label>
      </div>
    </div>
  );
}

function FieldStateSummary({ state }: { state: ReturnType<typeof getFieldState> }) {
  return (
    <span className={styles.stateSummary}>
      {state.lock !== "none" ? (
        <span>
          <LockKeyhole aria-hidden="true" size={11} />
          {state.lock}
        </span>
      ) : null}
      <span>{state.change}</span>
      <span>randomize {state.randomization}</span>
      {state.excluded ? <span>excluded</span> : null}
    </span>
  );
}

function DnaStateMatrix({
  dna,
  onMutation,
}: {
  dna: PromptDNA;
  onMutation: (result: MutationResult) => void;
}) {
  const targets = useMemo(() => listPopulatedDnaStateTargets(dna), [dna]);
  return (
    <section
      aria-labelledby="dna-state-matrix-heading"
      className={styles.stateMatrixSection}
    >
      <div className={styles.sectionHeading}>
        <div>
          <h2 id="dna-state-matrix-heading">All structured field states</h2>
          <p>
            Apply lock, change, randomization, or exclusion state without
            duplicating the field value editors. Root rows cover every nested
            field in that document group or stable-ID entity.
          </p>
        </div>
        <span className={styles.targetCount}>{targets.length} targets</span>
      </div>
      <div className={styles.stateMatrixScroller}>
        <table className={styles.stateMatrix}>
          <caption>
            State controls for every populated Prompt DNA document and entity
            target
          </caption>
          <thead>
            <tr>
              <th scope="col">Target</th>
              <th scope="col">Lock</th>
              <th scope="col">Change</th>
              <th scope="col">Randomize</th>
              <th scope="col">Exclude</th>
            </tr>
          </thead>
          <tbody>
            {targets.map((target, index) => (
              <Fragment key={target.key}>
                {index === 0 || targets[index - 1]?.group !== target.group ? (
                  <tr className={styles.stateGroupRow}>
                    <th colSpan={5} scope="rowgroup">
                      {target.group}
                    </th>
                  </tr>
                ) : null}
                <DnaStateRow
                  dna={dna}
                  onMutation={onMutation}
                  target={target}
                />
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function DnaStateRow({
  dna,
  target,
  onMutation,
}: {
  dna: PromptDNA;
  target: DnaStateTargetDescriptor;
  onMutation: (result: MutationResult) => void;
}) {
  const state = readDnaTargetState(dna, target.address);
  const accessibleName = `${target.group}, ${target.label}, ${formatAddress(
    target.address,
  )}`;
  return (
    <tr className={styles.stateTargetRow} data-inherited={state.inherited}>
      <th scope="row">
        <span
          className={styles.stateTargetLabel}
          style={{ paddingInlineStart: `${Math.min(target.depth, 4) * 8}px` }}
        >
          <strong>{target.label}</strong>
          <code>{formatAddress(target.address)}</code>
          {state.inherited ? <small>Includes inherited root state</small> : null}
        </span>
      </th>
      <td>
        <select
          aria-label={`${accessibleName} lock state`}
          onChange={(event) =>
            onMutation(
              applyDnaTargetState(dna, target.address, {
                lock: event.target.value as
                  | "none"
                  | "approximate"
                  | "exact",
              }),
            )
          }
          value={state.lock}
        >
          <option value="none">None</option>
          <option value="approximate">Approximate</option>
          <option value="exact">Exact</option>
        </select>
      </td>
      <td>
        <select
          aria-label={`${accessibleName} change state`}
          onChange={(event) =>
            onMutation(
              applyDnaTargetState(dna, target.address, {
                change: event.target.value as
                  | "preserve"
                  | "flexible"
                  | "regenerate",
              }),
            )
          }
          value={state.change}
        >
          <option value="preserve">Preserve</option>
          <option value="flexible">Flexible</option>
          <option value="regenerate">Regenerate</option>
        </select>
      </td>
      <td>
        <select
          aria-label={`${accessibleName} randomization state`}
          onChange={(event) =>
            onMutation(
              applyDnaTargetState(dna, target.address, {
                randomization: event.target.value as
                  | "disabled"
                  | "allowed"
                  | "required",
              }),
            )
          }
          value={state.randomization}
        >
          <option value="disabled">Off</option>
          <option value="allowed">Allowed</option>
          <option value="required">Required</option>
        </select>
      </td>
      <td>
        <label className={styles.matrixExcludeToggle}>
          <input
            aria-label={`${accessibleName} excluded`}
            checked={state.excluded}
            onChange={(event) =>
              onMutation(
                applyDnaTargetState(
                  dna,
                  target.address,
                  { excluded: event.target.checked },
                  { exclusionValue: target.label },
                ),
              )
            }
            type="checkbox"
          />
          <span>{state.excluded ? "On" : "Off"}</span>
        </label>
      </td>
    </tr>
  );
}

function QualitySummary({
  derivation,
}: {
  derivation: ReturnType<typeof derivePromptDnaWorkspace>;
}) {
  const score = derivation.quality?.score ?? 0;
  const ready = Boolean(derivation.composition);
  return (
    <div className={styles.qualitySummary}>
      <div>
        <span>Prompt score</span>
        <strong>{score}/100</strong>
      </div>
      <div>
        <span>DNA status</span>
        <strong data-ready={ready}>
          {ready ? (
            <Check aria-hidden="true" size={14} />
          ) : (
            <AlertTriangle aria-hidden="true" size={14} />
          )}
          {ready ? "Composable" : "Review required"}
        </strong>
      </div>
      <div>
        <span>Locks</span>
        <strong>{derivation.composition?.preservedLocks.length ?? 0}</strong>
      </div>
    </div>
  );
}

function SubjectSummary({ dna }: { dna: PromptDNA }) {
  return (
    <section
      aria-labelledby="subject-summary-heading"
      className={styles.subjectSection}
    >
      <div className={styles.sectionHeading}>
        <div>
          <h2 id="subject-summary-heading">Structured subjects</h2>
          <p>
            Human, creature, and vehicle identities remain separate in DNA and
            composition.
          </p>
        </div>
      </div>
      <div className={styles.subjectColumns}>
        <SubjectColumn
          empty="No human subject in this DNA."
          items={dna.humans.map(describeHuman)}
          title={`Humans · ${dna.humans.length}`}
        />
        <SubjectColumn
          empty="No creature subject in this DNA."
          items={dna.creatures.map(describeCreature)}
          title={`Creatures · ${dna.creatures.length}`}
        />
        <SubjectColumn
          empty="No vehicle in this DNA."
          items={dna.vehicles.map(describeVehicle)}
          title={`Vehicles · ${dna.vehicles.length}`}
        />
      </div>
    </section>
  );
}

function SubjectColumn({
  title,
  items,
  empty,
}: {
  title: string;
  items: string[];
  empty: string;
}) {
  return (
    <div className={styles.subjectColumn}>
      <h3>{title}</h3>
      {items.length > 0 ? (
        <ul>
          {items.map((item, index) => (
            <li key={`${item}-${index}`}>{item}</li>
          ))}
        </ul>
      ) : (
        <p>{empty}</p>
      )}
    </div>
  );
}

function IssueList({
  derivation,
}: {
  derivation: ReturnType<typeof derivePromptDnaWorkspace>;
}) {
  return (
    <div className={styles.issuePanel}>
      <h3>Validation and quality</h3>
      {derivation.issues.length > 0 ? (
        <ul>
          {derivation.issues.map((issue) => (
            <li data-severity={issue.severity} key={issue.id}>
              <AlertTriangle aria-hidden="true" size={14} />
              <div>
                <strong>{issue.message}</strong>
                {issue.repair ? <span>{issue.repair}</span> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.completeState}>
          <ShieldCheck aria-hidden="true" size={16} />
          No validation or lint issues.
        </p>
      )}
    </div>
  );
}

function ExclusionEditor({
  dna,
  exclusionText,
  onExclusionTextChange,
  onMutation,
  onSubmitted,
}: {
  dna: PromptDNA;
  exclusionText: string;
  onExclusionTextChange: (value: string) => void;
  onMutation: (result: MutationResult) => void;
  onSubmitted: () => void;
}) {
  return (
    <div className={styles.exclusionPanel}>
      <h3>Exclusions</h3>
      <div className={styles.inlineForm}>
        <input
          aria-label="New exclusion"
          onChange={(event) => onExclusionTextChange(event.target.value)}
          placeholder="Term or property"
          value={exclusionText}
        />
        <button
          onClick={() => {
            const result = addGlobalExclusion(dna, exclusionText);
            onMutation(result);
            if (result.applied) onSubmitted();
          }}
          type="button"
        >
          Add
        </button>
      </div>
      {dna.exclusions.length > 0 ? (
        <ul>
          {dna.exclusions.map((exclusion) => (
            <li key={exclusion.id}>
              <span>
                <strong>{exclusion.value}</strong>
                <small>{exclusion.kind}</small>
              </span>
              <button
                aria-label={`Remove exclusion ${exclusion.value}`}
                onClick={() =>
                  onMutation(removeExclusion(dna, exclusion.id))
                }
                type="button"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p>No exclusions recorded.</p>
      )}
    </div>
  );
}

function PositiveReframingPanel({
  records,
  acceptedIds,
  onAccept,
}: {
  records: ReturnType<
    typeof derivePromptDnaWorkspace
  >["positiveReframing"]["records"];
  acceptedIds: Set<string>;
  onAccept: (
    record: ReturnType<
      typeof derivePromptDnaWorkspace
    >["positiveReframing"]["records"][number],
  ) => void;
}) {
  const proposed = records.filter((record) => !acceptedIds.has(record.id));
  return (
    <div className={styles.reframePanel}>
      <h3>Positive reframing</h3>
      {proposed.length > 0 ? (
        <ul>
          {proposed.map((record) => (
            <li key={record.id}>
              <p>{record.positiveInstruction}</p>
              <button onClick={() => onAccept(record)} type="button">
                Accept wording
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p>
          Add an exclusion to review a direct positive visual instruction.
        </p>
      )}
    </div>
  );
}

function TransferDialog({
  mode,
  text,
  onTextChange,
  onImport,
  onClose,
}: {
  mode: "import" | "export";
  text: string;
  onTextChange: (value: string) => void;
  onImport: () => void;
  onClose: () => void;
}) {
  const importing = mode === "import";
  return (
    <div className={styles.dialogBackdrop}>
      <section
        aria-label={importing ? "Import Prompt DNA" : "Export Prompt DNA"}
        aria-modal="true"
        className={styles.transferDialog}
        role="dialog"
      >
        <header>
          <div>
            <h2>{importing ? "Import Prompt DNA" : "Export Prompt DNA"}</h2>
            <p>
              {importing
                ? "JSON is validated before the active document changes."
                : "The complete versioned document includes locks, exclusions, and randomization."}
            </p>
          </div>
          <button onClick={onClose} type="button">
            Close
          </button>
        </header>
        <textarea
          aria-label="Prompt DNA JSON"
          onChange={(event) => onTextChange(event.target.value)}
          readOnly={!importing}
          rows={18}
          value={text}
        />
        <footer>
          {importing ? (
            <button className={styles.primaryButton} onClick={onImport} type="button">
              <Upload aria-hidden="true" size={15} />
              Validate and import
            </button>
          ) : (
            <button
              className={styles.primaryButton}
              onClick={() => void copyText(text)}
              type="button"
            >
              <Clipboard aria-hidden="true" size={15} />
              Copy JSON
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}

function PersistenceBadge({ status }: { status: PersistenceStatus }) {
  const labels: Record<PersistenceStatus, string> = {
    loading: "Opening local database",
    ready: "Local database ready",
    saving: "Saving locally",
    saved: "Saved locally",
    error: "Local save unavailable",
  };
  return (
    <span className={styles.persistenceBadge} data-status={status}>
      {status === "saving" || status === "loading" ? (
        <RefreshCcw aria-hidden="true" size={13} />
      ) : status === "error" ? (
        <AlertTriangle aria-hidden="true" size={13} />
      ) : (
        <Check aria-hidden="true" size={13} />
      )}
      {labels[status]}
    </span>
  );
}

function describeHuman(human: HumanSubjectDNA): string {
  return [
    human.identity.name ||
      human.identity.description ||
      "Unnamed human subject",
    human.role,
    human.adultStatus.replace(/-/g, " "),
    human.wardrobe.garments.length
      ? `${human.wardrobe.garments.length} garment layer${
          human.wardrobe.garments.length === 1 ? "" : "s"
        }`
      : "wardrobe open",
    human.footwear
      ? `${human.footwear.silhouette.replace(/-/g, " ")} · ${
          human.footwear.soleProfile
        } sole`
      : "footwear open",
  ].join(" · ");
}

function describeCreature(creature: CreatureSubjectDNA): string {
  return [
    creature.identity.name || creature.identity.creatureType,
    creature.role,
    creature.scale?.label
      ? `${creature.scale.label.replace(/-/g, " ")} scale`
      : "scale open",
    creature.surface?.description || "surface open",
  ].join(" · ");
}

function describeVehicle(vehicle: VehicleDNA): string {
  const layers = [
    vehicle.paint ? "paint" : "",
    vehicle.wrap ? "wrap" : "",
    vehicle.livery ? "livery" : "",
    vehicle.decals.length ? `${vehicle.decals.length} decals` : "",
  ].filter(Boolean);
  return [
    `${vehicle.baseVehicle.manufacturer} ${vehicle.baseVehicle.model}`.trim() ||
      "Unnamed vehicle",
    vehicle.role,
    vehicle.modification.level.replace(/-/g, " "),
    layers.length ? layers.join(", ") : "visual layers open",
  ].join(" · ");
}

function formatAddress(
  address: DnaAddress,
): string {
  return `${address.scope}${"id" in address ? `:${address.id}` : ""}${
    address.path
  }`;
}

async function copyText(value: string): Promise<boolean> {
  if (!value || !navigator.clipboard?.writeText) return false;
  await navigator.clipboard.writeText(value);
  return true;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected workspace error.";
}
