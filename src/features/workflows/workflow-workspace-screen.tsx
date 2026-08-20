"use client";

import { AppShell } from "@/components/layout/app-shell";
import type { AuditRecord } from "@studio/database";
import {
  type WorkflowNode,
  type WorkflowRestorePoint,
  type WorkflowState,
} from "@studio/workflow-engine";
import {
  Check,
  ChevronRight,
  CirclePause,
  CirclePlay,
  History,
  ListOrdered,
  LoaderCircle,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  ShieldCheck,
  Undo2,
  Workflow,
} from "lucide-react";
import {
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import styles from "./workflow-workspace.module.css";
import {
  indexedDbWorkflowWorkspaceSource,
  type WorkflowProposalInput,
  type WorkflowWorkspaceSource,
} from "./workflow-workspace-source";

const EMPTY_PROPOSAL: WorkflowProposalInput = {
  summary: "",
  dnaPath: "/camera/angle",
  before: "",
  after: "",
  promptBefore: "",
  promptAfter: "",
};

export function WorkflowWorkspaceScreen({
  source = indexedDbWorkflowWorkspaceSource,
}: {
  source?: WorkflowWorkspaceSource;
}) {
  const [workflows, setWorkflows] = useState<WorkflowState[]>([]);
  const [workflowState, setWorkflowState] = useState<WorkflowState | null>(
    null,
  );
  const [audit, setAudit] = useState<AuditRecord[]>([]);
  const [restorePoints, setRestorePoints] = useState<WorkflowRestorePoint[]>(
    [],
  );
  const [selectedRestorePoint, setSelectedRestorePoint] = useState("");
  const [newName, setNewName] = useState("Prompt to result");
  const [editName, setEditName] = useState("");
  const [referencesEnabled, setReferencesEnabled] = useState(true);
  const [contextStyleEnabled, setContextStyleEnabled] = useState(true);
  const [proposal, setProposal] =
    useState<WorkflowProposalInput>(EMPTY_PROPOSAL);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(
    async (workflowId: string) => {
      const [nextAudit, nextRestorePoints] = await Promise.all([
        source.audit(workflowId),
        source.listRestorePoints(workflowId),
      ]);
      setAudit(nextAudit);
      setRestorePoints(nextRestorePoints);
      setSelectedRestorePoint((current) =>
        nextRestorePoints.some((point) => point.id === current)
          ? current
          : (nextRestorePoints.at(-1)?.id ?? ""),
      );
    },
    [source],
  );

  const selectWorkflow = useCallback(
    async (selected: WorkflowState) => {
      setWorkflowState(selected);
      setEditName(selected.definition.name);
      setReferencesEnabled(
        selected.definition.nodes.find(
          (node) => node.kind === "references",
        )?.enabled ?? false,
      );
      setContextStyleEnabled(
        selected.definition.nodes.find(
          (node) => node.kind === "context-style",
        )?.enabled ?? false,
      );
      await loadHistory(selected.definition.id);
    },
    [loadHistory],
  );

  useEffect(() => {
    let cancelled = false;
    void source
      .list()
      .then(async (nextWorkflows) => {
        if (cancelled) return;
        setWorkflows(nextWorkflows);
        if (nextWorkflows[0]) {
          await selectWorkflow(nextWorkflows[0]);
        }
      })
      .catch((cause) => {
        if (!cancelled) setError(errorMessage(cause));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectWorkflow, source]);

  const commit = useCallback(
    async (next: WorkflowState, success: string) => {
      setWorkflowState(next);
      setWorkflows((current) =>
        [next, ...current.filter(
          (item) => item.definition.id !== next.definition.id,
        )].sort(
          (left, right) =>
            right.updatedAt.localeCompare(left.updatedAt) ||
            left.definition.name.localeCompare(right.definition.name),
        ),
      );
      setEditName(next.definition.name);
      setReferencesEnabled(
        next.definition.nodes.find((node) => node.kind === "references")
          ?.enabled ?? false,
      );
      setContextStyleEnabled(
        next.definition.nodes.find((node) => node.kind === "context-style")
          ?.enabled ?? false,
      );
      await loadHistory(next.definition.id);
      setMessage(success);
    },
    [loadHistory],
  );

  const runAction = useCallback(
    async (
      action: () => Promise<WorkflowState>,
      success: string,
    ): Promise<void> => {
      setBusy(true);
      setError(null);
      setMessage(null);
      try {
        await commit(await action(), success);
      } catch (cause) {
        setError(errorMessage(cause));
      } finally {
        setBusy(false);
      }
    },
    [commit],
  );

  const createWorkflow = async (event: FormEvent) => {
    event.preventDefault();
    await runAction(
      () => source.create(newName),
      "Workflow created in local structured storage.",
    );
  };

  const saveWorkflow = async (event: FormEvent) => {
    event.preventDefault();
    if (!workflowState) return;
    await runAction(
      () =>
        source.edit(workflowState.definition.id, {
          name: editName,
          referencesEnabled,
          contextStyleEnabled,
        }),
      "Workflow definition saved.",
    );
  };

  const queueProposal = async (event: FormEvent) => {
    event.preventDefault();
    if (!workflowState) return;
    await runAction(
      () =>
        source.queueProposal(workflowState.definition.id, proposal),
      "Proposal queued for explicit review.",
    );
    setProposal(EMPTY_PROPOSAL);
  };

  const enabledNodes = useMemo(
    () =>
      workflowState?.definition.nodes.filter((node) => node.enabled) ?? [],
    [workflowState],
  );
  const activeNode =
    workflowState?.status === "running"
      ? enabledNodes[workflowState.currentNodeIndex]
      : null;
  const activeGenerationApproved =
    activeNode?.kind === "generate" &&
    workflowState?.approvals.some(
      (approval) =>
        approval.kind === "generation" &&
        approval.nodeId === activeNode.id &&
        approval.status === "approved",
    );
  const pendingApprovals =
    workflowState?.approvals.filter((item) => item.status === "pending") ?? [];

  return (
    <AppShell activeArea="Workflows">
      <main className={styles.workspace} aria-labelledby="workflow-title">
        <header className={styles.header}>
          <div>
            <h1 id="workflow-title">Workflows</h1>
            <p>
              Build a short, reviewable path from prompt to result. Every
              costly generation step waits for your approval.
            </p>
          </div>
          <a className={styles.studioLink} href="/studio">
            Open Prompt Architect
          </a>
        </header>

        {loading ? (
          <div className={styles.loading} role="status">
            <LoaderCircle aria-hidden="true" className={styles.spin} size={20} />
            Loading local workflows…
          </div>
        ) : (
          <>
            <section className={styles.workflowBar} aria-label="Workflow picker">
              <label>
                <span>Active workflow</span>
                <select
                  disabled={busy || workflows.length === 0}
                  onChange={(event) => {
                    const selected = workflows.find(
                      (item) =>
                        item.definition.id === event.target.value,
                    );
                    if (!selected) return;
                    setBusy(true);
                    setError(null);
                    void selectWorkflow(selected)
                      .catch((cause) => setError(errorMessage(cause)))
                      .finally(() => setBusy(false));
                  }}
                  value={workflowState?.definition.id ?? ""}
                >
                  {workflows.length === 0 ? (
                    <option value="">No saved workflows</option>
                  ) : null}
                  {workflows.map((item) => (
                    <option
                      key={item.definition.id}
                      value={item.definition.id}
                    >
                      {item.definition.name}
                    </option>
                  ))}
                </select>
              </label>
              <form className={styles.createForm} onSubmit={createWorkflow}>
                <label>
                  <span>New workflow name</span>
                  <input
                    maxLength={120}
                    onChange={(event) => setNewName(event.target.value)}
                    required
                    value={newName}
                  />
                </label>
                <button disabled={busy} type="submit">
                  <Plus aria-hidden="true" size={15} />
                  Create
                </button>
              </form>
            </section>

            {message ? (
              <p className={styles.message} role="status">
                {message}
              </p>
            ) : null}
            {error ? (
              <p className={styles.error} role="alert">
                {error}
              </p>
            ) : null}

            {workflowState ? (
              <div className={styles.layout}>
                <div className={styles.primaryColumn}>
                  <section
                    className={styles.flowPanel}
                    aria-labelledby="workflow-map-title"
                  >
                    <div className={styles.sectionHeading}>
                      <div>
                        <Workflow aria-hidden="true" size={18} />
                        <div>
                          <h2 id="workflow-map-title">
                            {workflowState.definition.name}
                          </h2>
                          <p>
                            Definition v{workflowState.definition.version} ·
                            revision {workflowState.revision}
                          </p>
                        </div>
                      </div>
                      <StatusLabel status={workflowState.status} />
                    </div>

                    <div className={styles.visualFlow} aria-hidden="true">
                      {workflowState.definition.nodes.map((node, index) => (
                        <div className={styles.visualStepWrap} key={node.id}>
                          <div
                            className={styles.visualStep}
                            data-state={nodeState(
                              workflowState,
                              node,
                              enabledNodes,
                            )}
                          >
                            <span>{index + 1}</span>
                            <strong>{node.title}</strong>
                          </div>
                          {index <
                          workflowState.definition.nodes.length - 1 ? (
                            <ChevronRight
                              className={styles.connector}
                              size={16}
                            />
                          ) : null}
                        </div>
                      ))}
                    </div>

                    <form
                      className={styles.orderedEditor}
                      onSubmit={saveWorkflow}
                    >
                      <div className={styles.editorHeading}>
                        <div>
                          <ListOrdered aria-hidden="true" size={17} />
                          <h3>Ordered-list editor</h3>
                        </div>
                        <p>
                          This linear editor mirrors the visual map for
                          keyboard and screen-reader use.
                        </p>
                      </div>
                      <label className={styles.nameField}>
                        <span>Workflow name</span>
                        <input
                          disabled={
                            busy ||
                            !["idle", "paused"].includes(
                              workflowState.status,
                            )
                          }
                          maxLength={120}
                          onChange={(event) => setEditName(event.target.value)}
                          required
                          value={editName}
                        />
                      </label>
                      <ol aria-label="Editable workflow steps">
                        {workflowState.definition.nodes.map((node, index) => {
                          const optional =
                            node.kind === "references" ||
                            node.kind === "context-style";
                          const checked =
                            node.kind === "references"
                              ? referencesEnabled
                              : node.kind === "context-style"
                                ? contextStyleEnabled
                                : true;
                          const current =
                            nodeState(
                              workflowState,
                              node,
                              enabledNodes,
                            ) === "current";
                          return (
                            <li
                              aria-current={current ? "step" : undefined}
                              data-state={nodeState(
                                workflowState,
                                node,
                                enabledNodes,
                              )}
                              key={node.id}
                            >
                              <span className={styles.stepNumber}>
                                {index + 1}
                              </span>
                              <span className={styles.stepCopy}>
                                <strong>{node.title}</strong>
                                <small>
                                  {optional
                                    ? "Optional semantic step"
                                    : "Required semantic step"}
                                </small>
                              </span>
                              {optional ? (
                                <label className={styles.stepToggle}>
                                  <input
                                    checked={checked}
                                    disabled={
                                      busy ||
                                      !["idle", "paused"].includes(
                                        workflowState.status,
                                      )
                                    }
                                    onChange={(event) => {
                                      if (node.kind === "references") {
                                        setReferencesEnabled(
                                          event.target.checked,
                                        );
                                      } else {
                                        setContextStyleEnabled(
                                          event.target.checked,
                                        );
                                      }
                                    }}
                                    type="checkbox"
                                  />
                                  <span>{checked ? "Included" : "Skipped"}</span>
                                </label>
                              ) : (
                                <span className={styles.requiredLabel}>
                                  Required
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ol>
                      <button
                        className={styles.saveButton}
                        disabled={
                          busy ||
                          !["idle", "paused"].includes(workflowState.status)
                        }
                        type="submit"
                      >
                        <Save aria-hidden="true" size={15} />
                        Save workflow
                      </button>
                    </form>
                  </section>

                  <section
                    className={styles.runPanel}
                    aria-labelledby="run-title"
                  >
                    <div className={styles.sectionHeading}>
                      <div>
                        <CirclePlay aria-hidden="true" size={18} />
                        <div>
                          <h2 id="run-title">Run control</h2>
                          <p>
                            Progress is manual. Nothing generates in the
                            background.
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className={styles.runSummary}>
                      <div>
                        <span>Current step</span>
                        <strong>
                          {activeNode?.title ??
                            (workflowState.status === "completed"
                              ? "Complete"
                              : workflowState.status === "awaiting-approval"
                                ? "Approval required"
                                : "Not running")}
                        </strong>
                      </div>
                      <div>
                        <span>Progress</span>
                        <strong>
                          {Math.min(
                            workflowState.currentNodeIndex,
                            enabledNodes.length,
                          )}{" "}
                          / {enabledNodes.length}
                        </strong>
                      </div>
                      <div>
                        <span>Pending reviews</span>
                        <strong>{pendingApprovals.length}</strong>
                      </div>
                    </div>
                    <div className={styles.actionRow}>
                      {workflowState.status === "idle" ||
                      workflowState.status === "completed" ? (
                        <button
                          disabled={busy}
                          onClick={() =>
                            void runAction(
                              () =>
                                source.start(
                                  workflowState.definition.id,
                                ),
                              workflowState.status === "completed"
                                ? "Workflow restarted. A new generation approval will be required."
                                : "Workflow started.",
                            )
                          }
                          type="button"
                        >
                          <Play aria-hidden="true" size={15} />
                          {workflowState.status === "completed"
                            ? "Run again"
                            : "Start"}
                        </button>
                      ) : null}
                      {workflowState.status === "running" ? (
                        <>
                          <button
                            className={styles.primaryAction}
                            disabled={busy}
                            onClick={() =>
                              void runAction(
                                () =>
                                  source.advance(
                                    workflowState.definition.id,
                                  ),
                                activeNode?.kind === "generate" &&
                                  !activeGenerationApproved
                                  ? "Generation approval requested."
                                  : `${activeNode?.title ?? "Step"} completed.`,
                              )
                            }
                            type="button"
                          >
                            <Check aria-hidden="true" size={15} />
                            {activeNode?.kind === "generate" &&
                            !activeGenerationApproved
                              ? "Request generation approval"
                              : `Complete ${activeNode?.title ?? "step"}`}
                          </button>
                          <button
                            disabled={busy}
                            onClick={() =>
                              void runAction(
                                () =>
                                  source.pause(
                                    workflowState.definition.id,
                                  ),
                                "Workflow paused.",
                              )
                            }
                            type="button"
                          >
                            <Pause aria-hidden="true" size={15} />
                            Pause
                          </button>
                        </>
                      ) : null}
                      {workflowState.status === "paused" ? (
                        <button
                          disabled={busy}
                          onClick={() =>
                            void runAction(
                              () =>
                                source.resume(
                                  workflowState.definition.id,
                                ),
                              "Workflow resumed.",
                            )
                          }
                          type="button"
                        >
                          <Play aria-hidden="true" size={15} />
                          Resume
                        </button>
                      ) : null}
                      {workflowState.status === "awaiting-approval" ? (
                        <p className={styles.waitingNote}>
                          Resolve every pending review below before continuing.
                        </p>
                      ) : null}
                    </div>
                  </section>

                  <section
                    className={styles.approvalPanel}
                    aria-labelledby="approval-title"
                  >
                    <div className={styles.sectionHeading}>
                      <div>
                        <ShieldCheck aria-hidden="true" size={18} />
                        <div>
                          <h2 id="approval-title">Approval history</h2>
                          <p>
                            Prompt and DNA changes stay reviewable and never
                            apply themselves.
                          </p>
                        </div>
                      </div>
                      <span className={styles.count}>
                        {workflowState.approvals.length}
                      </span>
                    </div>

                    {workflowState.approvals.length > 0 ? (
                      <ol className={styles.approvalList}>
                        {[...workflowState.approvals]
                          .reverse()
                          .map((approval) => (
                            <li
                              data-status={approval.status}
                              key={approval.id}
                            >
                              <header>
                                <div>
                                  <strong>{approval.summary}</strong>
                                  <span>
                                    {approval.kind === "generation"
                                      ? "Generation action"
                                      : "Change proposal"}
                                  </span>
                                </div>
                                <StatusLabel status={approval.status} />
                              </header>
                              {approval.dnaDiff.length > 0 ? (
                                <div className={styles.dnaDiff}>
                                  <h3>DNA diff</h3>
                                  <ul>
                                    {approval.dnaDiff.map((entry, index) => (
                                      <li key={`${entry.path}:${index}`}>
                                        <code>{entry.path}</code>
                                        <span>{displayValue(entry.before)}</span>
                                        <ChevronRight
                                          aria-label="changes to"
                                          size={14}
                                        />
                                        <span>{displayValue(entry.after)}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              ) : null}
                              {approval.promptBefore ||
                              approval.promptAfter ? (
                                <div className={styles.promptDiff}>
                                  <div>
                                    <span>Before</span>
                                    <pre>
                                      {approval.promptBefore ??
                                        "No previous clean prompt"}
                                    </pre>
                                  </div>
                                  <div>
                                    <span>Proposed</span>
                                    <pre>
                                      {approval.promptAfter ??
                                        "No proposed clean prompt"}
                                    </pre>
                                  </div>
                                </div>
                              ) : null}
                              {approval.status === "pending" ? (
                                <div className={styles.approvalActions}>
                                  <button
                                    className={styles.primaryAction}
                                    disabled={busy}
                                    onClick={() =>
                                      void runAction(
                                        () =>
                                          source.resolveApproval(
                                            workflowState.definition.id,
                                            approval.id,
                                            "approved",
                                          ),
                                        approval.kind === "generation"
                                          ? "Generation action approved. Continue manually when ready."
                                          : "Proposal approved for downstream application.",
                                      )
                                    }
                                    type="button"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    disabled={busy}
                                    onClick={() =>
                                      void runAction(
                                        () =>
                                          source.resolveApproval(
                                            workflowState.definition.id,
                                            approval.id,
                                            "rejected",
                                          ),
                                        "Approval rejected; workflow paused.",
                                      )
                                    }
                                    type="button"
                                  >
                                    Reject
                                  </button>
                                </div>
                              ) : null}
                            </li>
                          ))}
                      </ol>
                    ) : (
                      <p className={styles.empty}>
                        No approvals yet. Generation will create an explicit
                        review request.
                      </p>
                    )}

                    <details className={styles.proposalComposer}>
                      <summary>Queue a prompt or DNA proposal</summary>
                      <form onSubmit={queueProposal}>
                        <label>
                          <span>Review summary</span>
                          <input
                            maxLength={240}
                            onChange={(event) =>
                              setProposal((current) => ({
                                ...current,
                                summary: event.target.value,
                              }))
                            }
                            placeholder="Change only camera angle"
                            required
                            value={proposal.summary}
                          />
                        </label>
                        <label>
                          <span>DNA path</span>
                          <input
                            onChange={(event) =>
                              setProposal((current) => ({
                                ...current,
                                dnaPath: event.target.value,
                              }))
                            }
                            required
                            value={proposal.dnaPath}
                          />
                        </label>
                        <div className={styles.formPair}>
                          <label>
                            <span>Before value</span>
                            <input
                              onChange={(event) =>
                                setProposal((current) => ({
                                  ...current,
                                  before: event.target.value,
                                }))
                              }
                              required
                              value={proposal.before}
                            />
                          </label>
                          <label>
                            <span>Proposed value</span>
                            <input
                              onChange={(event) =>
                                setProposal((current) => ({
                                  ...current,
                                  after: event.target.value,
                                }))
                              }
                              required
                              value={proposal.after}
                            />
                          </label>
                        </div>
                        <div className={styles.formPair}>
                          <label>
                            <span>Clean prompt before</span>
                            <textarea
                              onChange={(event) =>
                                setProposal((current) => ({
                                  ...current,
                                  promptBefore: event.target.value,
                                }))
                              }
                              rows={3}
                              value={proposal.promptBefore}
                            />
                          </label>
                          <label>
                            <span>Clean prompt proposed</span>
                            <textarea
                              onChange={(event) =>
                                setProposal((current) => ({
                                  ...current,
                                  promptAfter: event.target.value,
                                }))
                              }
                              rows={3}
                              value={proposal.promptAfter}
                            />
                          </label>
                        </div>
                        <button disabled={busy} type="submit">
                          Queue for review
                        </button>
                      </form>
                    </details>
                  </section>
                </div>

                <aside
                  className={styles.historyColumn}
                  aria-label="Workflow history tools"
                >
                  <section aria-labelledby="history-controls-title">
                    <div className={styles.sectionHeading}>
                      <div>
                        <History aria-hidden="true" size={18} />
                        <div>
                          <h2 id="history-controls-title">State history</h2>
                          <p>Every restore remains undoable.</p>
                        </div>
                      </div>
                    </div>
                    <div className={styles.undoRow}>
                      <button
                        disabled={busy || workflowState.past.length === 0}
                        onClick={() =>
                          void runAction(
                            () =>
                              source.undo(workflowState.definition.id),
                            "Previous workflow state restored.",
                          )
                        }
                        type="button"
                      >
                        <Undo2 aria-hidden="true" size={15} />
                        Undo
                      </button>
                      <button
                        disabled={busy || workflowState.future.length === 0}
                        onClick={() =>
                          void runAction(
                            () =>
                              source.redo(workflowState.definition.id),
                            "Workflow state redone.",
                          )
                        }
                        type="button"
                      >
                        <Redo2 aria-hidden="true" size={15} />
                        Redo
                      </button>
                    </div>
                    <label className={styles.restorePicker}>
                      <span>Restore a selected snapshot</span>
                      <select
                        disabled={busy || restorePoints.length === 0}
                        onChange={(event) =>
                          setSelectedRestorePoint(event.target.value)
                        }
                        value={selectedRestorePoint}
                      >
                        {restorePoints.length === 0 ? (
                          <option value="">No snapshots yet</option>
                        ) : null}
                        {restorePoints.map((point) => (
                          <option key={point.id} value={point.id}>
                            Snapshot {point.historyIndex + 1} · definition v
                            {point.definitionVersion} · {point.status}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      className={styles.restoreButton}
                      disabled={busy || !selectedRestorePoint}
                      onClick={() =>
                        void runAction(
                          () =>
                            source.restoreSnapshot(
                              workflowState.definition.id,
                              selectedRestorePoint,
                            ),
                          "Selected snapshot restored. You can undo this restore.",
                        )
                      }
                      type="button"
                    >
                      <RotateCcw aria-hidden="true" size={15} />
                      Restore selected snapshot
                    </button>
                  </section>

                  <section aria-labelledby="audit-title">
                    <div className={styles.sectionHeading}>
                      <div>
                        <CirclePause aria-hidden="true" size={18} />
                        <div>
                          <h2 id="audit-title">Audit trail</h2>
                          <p>{audit.length} append-only events</p>
                        </div>
                      </div>
                    </div>
                    {audit.length > 0 ? (
                      <ol className={styles.auditList}>
                        {[...audit].reverse().map((entry) => (
                          <li key={entry.id}>
                            <span aria-hidden="true" />
                            <div>
                              <strong>{humanizeAction(entry.action)}</strong>
                              <time dateTime={entry.createdAt}>
                                {formatDate(entry.createdAt)}
                              </time>
                              {hasDetails(entry.details) ? (
                                <code>{JSON.stringify(entry.details)}</code>
                              ) : null}
                            </div>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className={styles.empty}>No audit events yet.</p>
                    )}
                  </section>
                </aside>
              </div>
            ) : (
              <section className={styles.emptyState}>
                <Workflow aria-hidden="true" size={28} />
                <h2>Create your first workflow</h2>
                <p>
                  The recipe will use only Prompt, References, Context /
                  Style, Generate, and Results.
                </p>
              </section>
            )}
          </>
        )}
      </main>
    </AppShell>
  );
}

function StatusLabel({ status }: { status: string }) {
  return (
    <span className={styles.statusLabel} data-status={status}>
      {status.replace("-", " ")}
    </span>
  );
}

function nodeState(
  workflowState: WorkflowState,
  node: WorkflowNode,
  enabledNodes: WorkflowNode[],
): "disabled" | "current" | "complete" | "upcoming" {
  if (!node.enabled) return "disabled";
  const enabledIndex = enabledNodes.findIndex((item) => item.id === node.id);
  if (workflowState.status === "completed") return "complete";
  if (enabledIndex < workflowState.currentNodeIndex) return "complete";
  if (enabledIndex === workflowState.currentNodeIndex) {
    return workflowState.status === "idle" ? "upcoming" : "current";
  }
  return "upcoming";
}

function displayValue(value: unknown): string {
  if (typeof value === "string") return value || "Empty";
  if (value === undefined) return "Not set";
  return JSON.stringify(value);
}

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : "Workflow action failed.";
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function humanizeAction(value: string): string {
  return value
    .split(".")
    .map((part) => part.replace("-", " "))
    .join(" · ")
    .replace(/^\w/, (letter) => letter.toUpperCase());
}

function hasDetails(value: unknown): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length > 0
  );
}
