"use client";
/* Local Blob URLs cannot use the Next image optimizer. */
/* eslint-disable @next/next/no-img-element */

import {
  AlertTriangle,
  CheckCircle2,
  FileImage,
  Focus,
  ImagePlus,
  Link2,
  LoaderCircle,
  Lock,
  LockOpen,
  ScanSearch,
  Trash2,
  Upload,
} from "lucide-react";
import {
  type ChangeEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import type {
  PromptVersionId,
  ReferenceId,
  ReferenceRole,
} from "@studio/shared-types";
import type {
  NormalizedRect,
  PromptDNAReference,
} from "@studio/prompt-dna";
import type {
  ReferenceExtractionReport,
  ReferenceUpdate,
} from "@studio/reference-engine";
import { AppShell } from "@/components/layout/app-shell";
import {
  indexedDbReferenceWorkspaceSource,
  REFERENCE_ROLES,
  type ReferenceExtractionRequest,
  type ReferenceWorkspaceItem,
  type ReferenceWorkspacePreview,
  type ReferenceWorkspaceSnapshot,
  type ReferenceWorkspaceSource,
} from "./reference-workspace-source";
import styles from "./reference-workspace.module.css";

export function ReferenceWorkspace({
  source = indexedDbReferenceWorkspaceSource,
}: {
  source?: ReferenceWorkspaceSource;
}) {
  const [snapshot, setSnapshot] =
    useState<ReferenceWorkspaceSnapshot | null>(null);
  const [selectedTargets, setSelectedTargets] = useState<string[]>([]);
  const [preview, setPreview] =
    useState<ReferenceWorkspacePreview | null>(null);
  const [selectedProposals, setSelectedProposals] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const urlsRef = useRef<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const replaceSnapshot = (next: ReferenceWorkspaceSnapshot) => {
    revokeUrls(urlsRef.current);
    urlsRef.current = next.items
      .map((item) => item.previewUrl)
      .filter(
        (url): url is string => Boolean(url?.startsWith("blob:")),
      );
    setSnapshot(next);
    setSelectedTargets((current) =>
      current.filter((key) =>
        next.items.some((item) =>
          item.extractionTargets.some(
            (target) => requestKey(item.referenceId, target.key) === key,
          ),
        ),
      ),
    );
    setPreview(null);
    setSelectedProposals([]);
  };

  useEffect(() => {
    let cancelled = false;
    void source
      .load()
      .then((loaded) => {
        if (cancelled) {
          revokeSnapshot(loaded);
          return;
        }
        replaceSnapshot(loaded);
        setMessage(null);
      })
      .catch((error) => {
        if (!cancelled) {
          setMessage(errorMessage(error, "References could not be loaded."));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      revokeUrls(urlsRef.current);
    };
  }, [source]);

  const run = async (
    key: string,
    action: () => Promise<ReferenceWorkspaceSnapshot>,
    success: string,
  ) => {
    setBusy(key);
    try {
      replaceSnapshot(await action());
      setMessage(success);
    } catch (error) {
      setMessage(errorMessage(error, "The reference change was not saved."));
    } finally {
      setBusy(null);
    }
  };

  const importFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) return;
    await run(
      "import",
      () => source.importFiles(files),
      `${files.length} ${files.length === 1 ? "reference" : "references"} imported.`,
    );
  };

  const reviewExtractions = async () => {
    const requests = selectedTargets.map(parseRequestKey);
    setBusy("preview");
    try {
      const nextPreview = await source.previewExtractions(requests);
      setPreview(nextPreview);
      setSelectedProposals(
        nextPreview.proposals
          .filter((proposal) => proposal.status !== "blocked")
          .map((proposal) => proposal.id),
      );
      setMessage(
        nextPreview.proposals.length
          ? "Extraction proposals are ready for review."
          : "Choose compatible Prompt DNA targets first.",
      );
    } catch (error) {
      setMessage(errorMessage(error, "Extraction could not be reviewed."));
    } finally {
      setBusy(null);
    }
  };

  const applyExtractions = async () => {
    if (!preview) return;
    await run(
      "apply",
      () =>
        source.applyExtractions(preview.report, selectedProposals),
      `${selectedProposals.length} reviewed ${
        selectedProposals.length === 1 ? "proposal" : "proposals"
      } applied to Prompt DNA.`,
    );
  };

  const activeItems =
    snapshot?.items.filter((item) => item.state === "include") ?? [];
  const ignoredItems =
    snapshot?.items.filter((item) => item.state === "ignore") ?? [];

  return (
    <AppShell
      activeArea="References"
      contextPanel={
        <ReferenceContextPanel
          activeCount={snapshot?.activeCount ?? 0}
          ignoredCount={ignoredItems.length}
          issues={snapshot?.issues ?? []}
          minimumCapacity={snapshot?.minimumCapacity ?? 6}
        />
      }
      contextPanelLabel="Reference health"
    >
      <main
        aria-labelledby="reference-workspace-title"
        className={styles.workspace}
      >
        <header className={styles.header}>
          <div>
            <p className={styles.eyebrow}>Prompt DNA evidence</p>
            <h1 id="reference-workspace-title">References</h1>
            <p>
              Assign precise visual roles, control influence, and review
              selective DNA extraction before any field changes.
            </p>
          </div>
          <div className={styles.headerActions}>
            <span className={styles.capacity}>
              <strong>{snapshot?.activeCount ?? 0}</strong>
              active · {snapshot?.minimumCapacity ?? 6}+ ready
            </span>
            <input
              accept="image/png,image/jpeg,image/webp,image/gif"
              aria-label="Import reference images"
              className={styles.hiddenInput}
              multiple
              onChange={(event) => void importFiles(event)}
              ref={fileInputRef}
              type="file"
            />
            <button
              className={styles.importButton}
              disabled={busy === "import"}
              onClick={() => fileInputRef.current?.click()}
              type="button"
            >
              {busy === "import" ? (
                <LoaderCircle aria-hidden="true" className={styles.spin} size={16} />
              ) : (
                <Upload aria-hidden="true" size={16} />
              )}
              Import images
            </button>
          </div>
        </header>

        {message ? (
          <p className={styles.message} role="status">
            {message}
          </p>
        ) : null}

        {loading ? (
          <EmptyState
            icon={<LoaderCircle aria-hidden="true" className={styles.spin} />}
            title="Loading reference workspace"
          >
            Restoring local images, roles, locks, and Prompt DNA links.
          </EmptyState>
        ) : !snapshot || snapshot.items.length === 0 ? (
          <EmptyState
            icon={<ImagePlus aria-hidden="true" />}
            title="Build a visual evidence set"
          >
            <span>
              Import multiple local images. The workspace supports six or more
              active references without flattening their individual roles.
            </span>
            <button
              onClick={() => fileInputRef.current?.click()}
              type="button"
            >
              Choose reference images
            </button>
          </EmptyState>
        ) : (
          <>
            <section
              aria-labelledby="active-references-title"
              className={styles.referenceSection}
            >
              <SectionHeader
                count={activeItems.length}
                id="active-references-title"
                title="Active references"
              >
                Included references are sent in explicit priority order.
              </SectionHeader>
              <div className={styles.grid}>
                {activeItems.map((item) => (
                  <ReferenceCard
                    busy={busy}
                    item={item}
                    key={item.referenceId}
                    onLink={(promptVersionId) =>
                      run(
                        `link:${item.referenceId}`,
                        () =>
                          source.linkPromptVersion(
                            item.referenceId,
                            promptVersionId,
                          ),
                        "Prompt-version link saved.",
                      )
                    }
                    onLock={(locked) =>
                      run(
                        `lock:${item.referenceId}`,
                        () => source.setLocked(item.referenceId, locked),
                        locked
                          ? "Reference controls locked."
                          : "Reference controls unlocked.",
                      )
                    }
                    onRemove={() =>
                      run(
                        `remove:${item.referenceId}`,
                        () => source.remove(item.referenceId),
                        "Reference removed from the workspace.",
                      )
                    }
                    onTargetToggle={(targetKey, selected) =>
                      setSelectedTargets((current) =>
                        toggleValue(
                          current,
                          requestKey(item.referenceId, targetKey),
                          selected,
                        ),
                      )
                    }
                    onUpdate={(update, success) =>
                      run(
                        `update:${item.referenceId}`,
                        () => source.update(item.referenceId, update),
                        success,
                      )
                    }
                    selectedTargetKeys={selectedTargets}
                  />
                ))}
              </div>
            </section>

            {ignoredItems.length ? (
              <details className={styles.ignoredSection}>
                <summary>
                  Ignored references <span>{ignoredItems.length}</span>
                </summary>
                <div className={styles.grid}>
                  {ignoredItems.map((item) => (
                    <ReferenceCard
                      busy={busy}
                      item={item}
                      key={item.referenceId}
                      onLink={(promptVersionId) =>
                        run(
                          `link:${item.referenceId}`,
                          () =>
                            source.linkPromptVersion(
                              item.referenceId,
                              promptVersionId,
                            ),
                          "Prompt-version link saved.",
                        )
                      }
                      onLock={(locked) =>
                        run(
                          `lock:${item.referenceId}`,
                          () => source.setLocked(item.referenceId, locked),
                          locked
                            ? "Reference controls locked."
                            : "Reference controls unlocked.",
                        )
                      }
                      onRemove={() =>
                        run(
                          `remove:${item.referenceId}`,
                          () => source.remove(item.referenceId),
                          "Reference removed from the workspace.",
                        )
                      }
                      onTargetToggle={() => undefined}
                      onUpdate={(update, success) =>
                        run(
                          `update:${item.referenceId}`,
                          () => source.update(item.referenceId, update),
                          success,
                        )
                      }
                      selectedTargetKeys={[]}
                    />
                  ))}
                </div>
              </details>
            ) : null}

            <ExtractionReview
              busy={busy}
              onApply={() => void applyExtractions()}
              onProposalToggle={(proposalId, selected) =>
                setSelectedProposals((current) =>
                  toggleValue(current, proposalId, selected),
                )
              }
              onReview={() => void reviewExtractions()}
              preview={preview}
              selectedProposalIds={selectedProposals}
              selectedTargetCount={selectedTargets.length}
            />
          </>
        )}
      </main>
    </AppShell>
  );
}

function ReferenceCard({
  busy,
  item,
  onLink,
  onLock,
  onRemove,
  onTargetToggle,
  onUpdate,
  selectedTargetKeys,
}: {
  busy: string | null;
  item: ReferenceWorkspaceItem;
  onLink: (promptVersionId: PromptVersionId) => Promise<void>;
  onLock: (locked: boolean) => Promise<void>;
  onRemove: () => Promise<void>;
  onTargetToggle: (targetKey: string, selected: boolean) => void;
  onUpdate: (update: ReferenceUpdate, success: string) => Promise<void>;
  selectedTargetKeys: string[];
}) {
  const [notes, setNotes] = useState(item.notes);
  const [promptVersion, setPromptVersion] = useState(
    item.promptVersionId ?? "",
  );
  const disabled =
    item.locked ||
    busy === `update:${item.referenceId}` ||
    busy === `remove:${item.referenceId}`;
  const focus = item.focusRegions[0] ?? null;

  return (
    <article className={styles.card} data-state={item.state}>
      <div className={styles.preview}>
        {item.previewUrl ? (
          <img alt="" src={item.previewUrl} />
        ) : (
          <span>
            <FileImage aria-hidden="true" size={28} />
            Local preview unavailable
          </span>
        )}
        <div>
          <span>Priority {item.priority}</span>
          <span>Weight {item.weight.toFixed(2)}</span>
        </div>
      </div>

      <header className={styles.cardHeader}>
        <div>
          <h3 title={item.title}>{item.title}</h3>
          <code>{item.assetVersionId}</code>
        </div>
        <button
          aria-label={`${item.locked ? "Unlock" : "Lock"} ${item.title}`}
          aria-pressed={item.locked}
          className={styles.iconButton}
          disabled={busy === `lock:${item.referenceId}`}
          onClick={() => void onLock(!item.locked)}
          type="button"
        >
          {item.locked ? (
            <Lock aria-hidden="true" size={15} />
          ) : (
            <LockOpen aria-hidden="true" size={15} />
          )}
        </button>
      </header>

      {item.locked ? (
        <p className={styles.lockNotice}>
          Exact reference controls are preserved until you unlock this card.
        </p>
      ) : null}

      <div className={styles.controlGrid}>
        <label>
          <span>Participation</span>
          <select
            disabled={disabled}
            onChange={(event) =>
              void onUpdate(
                {
                  state: event.target.value as PromptDNAReference["state"],
                },
                event.target.value === "include"
                  ? "Reference included."
                  : "Reference ignored.",
              )
            }
            value={item.state}
          >
            <option value="include">Include</option>
            <option value="ignore">Ignore</option>
          </select>
        </label>
        <label>
          <span>Priority · 0–100</span>
          <input
            defaultValue={item.priority}
            disabled={disabled}
            max={100}
            min={0}
            onBlur={(event) =>
              void onUpdate(
                { priority: clamp(Number(event.target.value), 0, 100) },
                "Reference priority saved.",
              )
            }
            type="number"
          />
        </label>
        <label>
          <span>Weight · 0–1</span>
          <input
            defaultValue={item.weight}
            disabled={disabled}
            max={1}
            min={0}
            onBlur={(event) =>
              void onUpdate(
                { weight: clamp(Number(event.target.value), 0, 1) },
                "Reference weight saved.",
              )
            }
            step={0.05}
            type="number"
          />
        </label>
      </div>

      <label className={styles.rolePicker}>
        <span>Reference roles</span>
        <small>Use Ctrl/Cmd to select more than one role.</small>
        <select
          aria-label={`Roles for ${item.title}`}
          disabled={disabled}
          multiple
          onChange={(event) => {
            const roles = Array.from(event.target.selectedOptions).map(
              (option) => option.value as ReferenceRole,
            );
            if (roles.length) {
              void onUpdate({ roles }, "Reference roles saved.");
            }
          }}
          size={5}
          value={item.roles}
        >
          {REFERENCE_ROLES.map((role) => (
            <option key={role} value={role}>
              {roleLabel(role)}
            </option>
          ))}
        </select>
      </label>

      <RectEditor
        disabled={disabled}
        label="Crop"
        onChange={(crop) =>
          void onUpdate({ crop }, "Reference crop saved.")
        }
        value={item.crop}
      />
      <RectEditor
        disabled={disabled}
        label="Focus region"
        onChange={(nextFocus) =>
          void onUpdate(
            { focusRegions: nextFocus ? [nextFocus] : [] },
            "Reference focus region saved.",
          )
        }
        value={focus}
      />

      <label className={styles.notes}>
        <span>Notes</span>
        <textarea
          disabled={disabled}
          maxLength={2000}
          onBlur={() => {
            if (notes !== item.notes) {
              void onUpdate({ notes }, "Reference notes saved.");
            }
          }}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Describe what should be used or ignored."
          value={notes}
        />
      </label>

      <div className={styles.versionLink}>
        <label>
          <span>Prompt version link</span>
          <input
            disabled={disabled}
            onChange={(event) => setPromptVersion(event.target.value)}
            placeholder="V1-Cinematic-1"
            value={promptVersion}
          />
        </label>
        <button
          disabled={disabled || !promptVersion.trim()}
          onClick={() =>
            void onLink(promptVersion.trim() as PromptVersionId)
          }
          type="button"
        >
          <Link2 aria-hidden="true" size={14} />
          Link
        </button>
      </div>

      {item.state === "include" ? (
        <fieldset className={styles.targetPicker}>
          <legend>
            <ScanSearch aria-hidden="true" size={14} />
            Selective extraction targets
          </legend>
          {item.extractionTargets.length ? (
            item.extractionTargets.map((target) => {
              const key = requestKey(item.referenceId, target.key);
              return (
                <label key={target.key}>
                  <input
                    checked={selectedTargetKeys.includes(key)}
                    onChange={(event) =>
                      onTargetToggle(target.key, event.target.checked)
                    }
                    type="checkbox"
                  />
                  <span>{target.label}</span>
                  <small>{roleLabel(target.role)}</small>
                </label>
              );
            })
          ) : (
            <p>
              Assign a role compatible with a populated Prompt DNA field to
              expose extraction targets.
            </p>
          )}
        </fieldset>
      ) : null}

      {item.populatedTargets.length ? (
        <div className={styles.populated}>
          <strong>Previously populated</strong>
          {item.populatedTargets.map((target) => (
            <code key={JSON.stringify(target)}>{formatTarget(target)}</code>
          ))}
        </div>
      ) : null}

      <footer className={styles.cardFooter}>
        <button
          className={styles.removeButton}
          disabled={disabled}
          onClick={() => void onRemove()}
          type="button"
        >
          <Trash2 aria-hidden="true" size={14} />
          Remove
        </button>
      </footer>
    </article>
  );
}

function RectEditor({
  disabled,
  label,
  onChange,
  value,
}: {
  disabled: boolean;
  label: string;
  onChange: (value: NormalizedRect | null) => void;
  value: NormalizedRect | null;
}) {
  const nextRect = (
    property: keyof NormalizedRect,
    nextValue: number,
  ): NormalizedRect => ({
    ...(value ?? { x: 0, y: 0, width: 1, height: 1 }),
    [property]: clamp(nextValue, 0, 1),
  });
  return (
    <fieldset className={styles.rectEditor}>
      <legend>
        <Focus aria-hidden="true" size={13} />
        {label}
      </legend>
      <label className={styles.rectToggle}>
        <input
          checked={Boolean(value)}
          disabled={disabled}
          onChange={(event) =>
            onChange(
              event.target.checked
                ? { x: 0, y: 0, width: 1, height: 1 }
                : null,
            )
          }
          type="checkbox"
        />
        Enable normalized {label.toLocaleLowerCase("en")}
      </label>
      {value ? (
        <div>
          {(["x", "y", "width", "height"] as const).map((property) => (
            <label key={property}>
              <span>{property}</span>
              <input
                aria-label={`${label} ${property}`}
                disabled={disabled}
                max={1}
                min={0}
                onBlur={(event) =>
                  onChange(nextRect(property, Number(event.target.value)))
                }
                step={0.05}
                type="number"
                defaultValue={value[property]}
              />
            </label>
          ))}
        </div>
      ) : null}
    </fieldset>
  );
}

function ExtractionReview({
  busy,
  onApply,
  onProposalToggle,
  onReview,
  preview,
  selectedProposalIds,
  selectedTargetCount,
}: {
  busy: string | null;
  onApply: () => void;
  onProposalToggle: (proposalId: string, selected: boolean) => void;
  onReview: () => void;
  preview: ReferenceWorkspacePreview | null;
  selectedProposalIds: string[];
  selectedTargetCount: number;
}) {
  return (
    <section
      aria-labelledby="extraction-review-title"
      className={styles.extraction}
    >
      <header>
        <div>
          <p className={styles.eyebrow}>Reviewable DNA changes</p>
          <h2 id="extraction-review-title">Selective extraction</h2>
          <p>
            Only checked fields are proposed. Exact locks stay blocked and
            competing interpretations remain visible.
          </p>
        </div>
        <button
          disabled={!selectedTargetCount || busy === "preview"}
          onClick={onReview}
          type="button"
        >
          <ScanSearch aria-hidden="true" size={15} />
          Review {selectedTargetCount || ""} selected
        </button>
      </header>

      {preview ? (
        <div className={styles.extractionBody}>
          {preview.report.warnings.length ? (
            <ul className={styles.warningList} aria-label="Extraction warnings">
              {preview.report.warnings.map((issue, index) => (
                <li key={`${issue.code}:${index}`}>
                  <AlertTriangle aria-hidden="true" size={14} />
                  <span>
                    <strong>{issue.code}</strong>
                    {issue.message}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.readyNotice}>
              <CheckCircle2 aria-hidden="true" size={15} />
              No lock or compatibility conflicts found.
            </p>
          )}

          <div className={styles.proposalList}>
            {preview.proposals.map((proposal) => (
              <label
                data-status={proposal.status}
                key={proposal.id}
              >
                <input
                  checked={selectedProposalIds.includes(proposal.id)}
                  disabled={proposal.status === "blocked"}
                  onChange={(event) =>
                    onProposalToggle(proposal.id, event.target.checked)
                  }
                  type="checkbox"
                />
                <span>
                  <strong>{proposal.label}</strong>
                  <small>
                    {proposal.referenceTitle} ·{" "}
                    {Math.round(proposal.confidence * 100)}% confidence
                  </small>
                  <em>{proposal.explanation}</em>
                </span>
                <b>{proposal.status}</b>
              </label>
            ))}
          </div>
          <footer>
            <span>
              {selectedProposalIds.length} reviewed{" "}
              {selectedProposalIds.length === 1 ? "change" : "changes"}
            </span>
            <button
              disabled={
                !selectedProposalIds.length || busy === "apply"
              }
              onClick={onApply}
              type="button"
            >
              {busy === "apply" ? (
                <LoaderCircle
                  aria-hidden="true"
                  className={styles.spin}
                  size={15}
                />
              ) : (
                <CheckCircle2 aria-hidden="true" size={15} />
              )}
              Apply to Prompt DNA
            </button>
          </footer>
        </div>
      ) : (
        <p className={styles.extractionPlaceholder}>
          Select one or more compatible targets on the reference cards, then
          review the lock-aware proposals here.
        </p>
      )}
    </section>
  );
}

function ReferenceContextPanel({
  activeCount,
  ignoredCount,
  issues,
  minimumCapacity,
}: {
  activeCount: number;
  ignoredCount: number;
  issues: ReferenceWorkspaceSnapshot["issues"];
  minimumCapacity: number;
}) {
  return (
    <div className={styles.context}>
      <section>
        <span>Active evidence</span>
        <strong>
          {activeCount} / {minimumCapacity}+
        </strong>
        <p>
          The six-slot indicator is a minimum capacity, not a hard reference
          limit.
        </p>
      </section>
      <section>
        <span>Ignored</span>
        <strong>{ignoredCount}</strong>
        <p>Ignored images stay linked without influencing extraction.</p>
      </section>
      <section>
        <span>Configuration health</span>
        <strong>{issues.length ? `${issues.length} review` : "Clear"}</strong>
        {issues.length ? (
          <ul>
            {issues.map((issue, index) => (
              <li key={`${issue.code}:${index}`}>
                <AlertTriangle aria-hidden="true" size={13} />
                {issue.message}
              </li>
            ))}
          </ul>
        ) : (
          <p>No role, crop, or participation conflicts detected.</p>
        )}
      </section>
    </div>
  );
}

function EmptyState({
  children,
  icon,
  title,
}: {
  children: ReactNode;
  icon: ReactNode;
  title: string;
}) {
  return (
    <section className={styles.empty}>
      {icon}
      <h2>{title}</h2>
      <div>{children}</div>
    </section>
  );
}

function SectionHeader({
  children,
  count,
  id,
  title,
}: {
  children: ReactNode;
  count: number;
  id: string;
  title: string;
}) {
  return (
    <header className={styles.sectionHeader}>
      <div>
        <h2 id={id}>{title}</h2>
        <p>{children}</p>
      </div>
      <span>{count}</span>
    </header>
  );
}

function requestKey(referenceId: ReferenceId, targetKey: string) {
  return `${referenceId}\u001f${targetKey}`;
}

function parseRequestKey(value: string): ReferenceExtractionRequest {
  const [referenceId, targetKey] = value.split("\u001f");
  return {
    referenceId: referenceId as ReferenceId,
    targetKey,
  };
}

function toggleValue(values: string[], value: string, selected: boolean) {
  if (selected) return values.includes(value) ? values : [...values, value];
  return values.filter((candidate) => candidate !== value);
}

function roleLabel(role: ReferenceRole) {
  return role
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (value) => value.toUpperCase());
}

function formatTarget(target: ReferenceExtractionReport["allowedTargets"][number]) {
  return target.scope === "document"
    ? `document${target.path}`
    : `${target.scope}:${target.id}${target.path}`;
}

function clamp(value: number, minimum: number, maximum: number) {
  return Number.isFinite(value)
    ? Math.min(maximum, Math.max(minimum, value))
    : minimum;
}

function revokeSnapshot(snapshot: ReferenceWorkspaceSnapshot) {
  revokeUrls(
    snapshot.items
      .map((item) => item.previewUrl)
      .filter((url): url is string => Boolean(url?.startsWith("blob:"))),
  );
}

function revokeUrls(urls: readonly string[]) {
  for (const url of urls) URL.revokeObjectURL(url);
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}
