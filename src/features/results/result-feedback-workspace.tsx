"use client";

import { AppShell } from "@/components/layout/app-shell";
import {
  feedbackCategoryFor,
  requiredFeedbackCriteria,
  type FeedbackCriterion,
  type FeedbackOutcome,
  type LessonScopeKind,
  type ResultCriterionAssessment,
} from "@studio/result-feedback";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Check,
  CircleAlert,
  GitBranch,
  LoaderCircle,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  createLessonAssessment,
  indexedDbResultFeedbackWorkspaceSource,
  parseCorrectionValue,
  targetForFeedbackCriterion,
  variationAxisForCriterion,
  type ResultFeedbackContext,
  type ResultFeedbackWorkspaceSource,
} from "./result-feedback-source";

const SCOPES: Array<{ value: LessonScopeKind; label: string }> = [
  { value: "global", label: "Global" },
  { value: "project", label: "Project" },
  { value: "preset", label: "Preset" },
  { value: "model", label: "Model" },
];

type ReviewOutcome = FeedbackOutcome | "";

export function ResultFeedbackWorkspace({
  initialResultId = "",
  source = indexedDbResultFeedbackWorkspaceSource,
}: {
  initialResultId?: string;
  source?: ResultFeedbackWorkspaceSource;
}) {
  const [resultIds, setResultIds] = useState<string[]>([]);
  const [selectedResultId, setSelectedResultId] = useState(initialResultId);
  const [context, setContext] = useState<ResultFeedbackContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<
    Partial<Record<FeedbackCriterion, ReviewOutcome>>
  >({});
  const [notes, setNotes] = useState<
    Partial<Record<FeedbackCriterion, string>>
  >({});
  const [lessonCriterion, setLessonCriterion] =
    useState<FeedbackCriterion | null>(null);
  const [lessonStatement, setLessonStatement] = useState("");
  const [lessonScopes, setLessonScopes] = useState<LessonScopeKind[]>([]);
  const [correctionCriterion, setCorrectionCriterion] =
    useState<FeedbackCriterion | null>(null);
  const [correctionInstruction, setCorrectionInstruction] = useState("");
  const [correctionValue, setCorrectionValue] = useState("");
  const [selectedLocks, setSelectedLocks] = useState<string[]>([]);
  const [branchLabel, setBranchLabel] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void source
      .listResults()
      .then((results) => {
        if (cancelled) return;
        const ids = results.map((result) => result.id);
        setResultIds(ids);
        setSelectedResultId((current) =>
          current && ids.includes(current) ? current : ids[0] ?? "",
        );
      })
      .catch((error) => {
        if (!cancelled) {
          setMessage(errorMessage(error, "Results could not be listed."));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [source]);

  useEffect(() => {
    if (!selectedResultId) {
      return;
    }
    let cancelled = false;
    void source
      .load(selectedResultId)
      .then((loaded) => {
        if (cancelled) return;
        setContext(loaded);
        setBranchLabel(null);
        if (loaded.feedback) {
          setOutcomes(
            Object.fromEntries(
              loaded.feedback.assessments.map((assessment) => [
                assessment.criterion,
                assessment.outcome,
              ]),
            ),
          );
          setNotes(
            Object.fromEntries(
              loaded.feedback.assessments.map((assessment) => [
                assessment.criterion,
                assessment.notes,
              ]),
            ),
          );
        } else {
          setOutcomes({});
          setNotes({});
        }
        setSelectedLocks([]);
        setMessage(null);
      })
      .catch((error) => {
        if (!cancelled) {
          setContext(null);
          setMessage(errorMessage(error, "Result feedback could not load."));
        }
      })
      .finally(() => {
        if (!cancelled) setBusy(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedResultId, source]);

  const criteria = useMemo(
    () => (context ? requiredFeedbackCriteria(context.dna) : []),
    [context],
  );
  const failedCriteria = criteria.filter(
    (criterion) => outcomes[criterion] === "failure",
  );
  const complete =
    criteria.length > 0 &&
    criteria.every((criterion) => {
      const outcome = outcomes[criterion];
      return (
        (outcome === "success" || outcome === "failure") &&
        (outcome !== "failure" || Boolean(notes[criterion]?.trim()))
      );
    });

  const saveReview = async () => {
    if (!context || !complete) return;
    setBusy("review");
    setMessage(null);
    try {
      const assessments = criteria.map((criterion) => {
        const assessment: ResultCriterionAssessment = {
          criterion,
          outcome: outcomes[criterion] as "success" | "failure",
          target: targetForFeedbackCriterion(context.dna, criterion),
          notes: notes[criterion]?.trim() ?? "",
        };
        return criterion === lessonCriterion
          ? createLessonAssessment(
              assessment,
              lessonStatement,
              lessonScopes,
            )
          : assessment;
      });
      const target = correctionCriterion
        ? targetForFeedbackCriterion(context.dna, correctionCriterion)
        : null;
      const axis = correctionCriterion
        ? variationAxisForCriterion(correctionCriterion)
        : null;
      const correctionCandidate =
        correctionCriterion &&
        target &&
        axis &&
        correctionValue.trim() &&
        correctionInstruction.trim()
          ? {
              id: `correction:${crypto.randomUUID()}`,
              title: `Correct ${criterionLabel(correctionCriterion)}`,
              instruction: correctionInstruction.trim(),
              resolves: [correctionCriterion],
              axis,
              operations: [
                {
                  op: "set" as const,
                  target,
                  value: parseCorrectionValue(correctionValue),
                },
              ],
              allowedTargets: [target],
            }
          : null;
      const saved = await source.saveReview({
        resultId: context.result.id,
        assessments,
        correctionCandidate,
      });
      setContext(saved);
      setSelectedLocks([]);
      setBranchLabel(null);
      setMessage(
        "Review saved. Corrections, locks, and lessons remain proposals until you explicitly use them.",
      );
    } catch (error) {
      setMessage(errorMessage(error, "The review could not be saved."));
    } finally {
      setBusy(null);
    }
  };

  const recordLessons = async () => {
    if (!context?.feedback) return;
    setBusy("lessons");
    try {
      setContext(await source.recordLessons(context.result.id));
      setMessage("Review lessons recorded with scoped confidence evidence.");
    } catch (error) {
      setMessage(errorMessage(error, "Lessons could not be recorded."));
    } finally {
      setBusy(null);
    }
  };

  const createBranch = async () => {
    if (!context?.feedback?.smallestCorrection) return;
    setBusy("branch");
    try {
      const locks = context.feedback.lockSuggestions
        .filter((suggestion) =>
          selectedLocks.includes(addressKey(suggestion.target)),
        )
        .map((suggestion) => suggestion.target);
      const linked = await source.createNextBranch(context.result.id, locks);
      setBranchLabel(linked.version.versionId);
      setMessage(
        `Created ${linked.version.versionId} as a linked child. The reviewed parent was preserved.`,
      );
    } catch (error) {
      setMessage(errorMessage(error, "The linked branch could not be created."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <AppShell activeArea="Results">
      <main className="feedback-workspace" aria-labelledby="feedback-title">
        <header className="feedback-header">
          <div>
            <a href="/results">
              <ArrowLeft aria-hidden="true" size={14} />
              Results
            </a>
            <p className="eyebrow">Manual structured review</p>
            <h1 id="feedback-title">Result feedback & learning</h1>
            <p>
              Compare one result with its exact Prompt DNA, record evidence,
              and create only the next branch you explicitly approve.
            </p>
          </div>
          <label className="feedback-result-picker">
            <span>Result</span>
            <select
              disabled={loading || resultIds.length === 0}
              onChange={(event) => {
                setSelectedResultId(event.target.value);
              }}
              value={selectedResultId}
            >
              {resultIds.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
          </label>
        </header>

        {message ? (
          <p className="feedback-message" role="status">
            {message}
          </p>
        ) : null}

        {loading ||
        (selectedResultId &&
          context?.result.id !== selectedResultId &&
          !message) ? (
          <div className="feedback-empty" role="status">
            <LoaderCircle aria-hidden="true" className="spin" size={24} />
            <strong>Loading result evidence</strong>
          </div>
        ) : resultIds.length === 0 ? (
          <div className="feedback-empty">
            <Sparkles aria-hidden="true" size={25} />
            <strong>No generated results to review</strong>
            <span>
              Prompt-only mode remains available. Feedback starts after an
              approved provider result has been saved.
            </span>
            <a href="/studio">Open Prompt Architect</a>
          </div>
        ) : !context ? (
          <div className="feedback-empty">
            <CircleAlert aria-hidden="true" size={25} />
            <strong>Structured evidence unavailable</strong>
            <span>{message}</span>
          </div>
        ) : (
          <>
            <section className="feedback-evidence">
              <div>
                <span className="layer-kicker">Exact generation evidence</span>
                <strong>{context.result.providerId}</strong>
                <small>{context.result.modelId}</small>
              </div>
              <div>
                <span>Prompt DNA</span>
                <code>{context.dna.id}</code>
              </div>
              <details>
                <summary>Exact clean render prompt</summary>
                <p>{context.result.cleanRenderPrompt}</p>
              </details>
              <p>
                No output is ranked, recommended, or selected automatically.
              </p>
            </section>

            <div className="feedback-layout">
              <section className="feedback-review-panel" aria-labelledby="criteria-title">
                <header>
                  <div>
                    <span className="layer-kicker">Required criteria</span>
                    <h2 id="criteria-title">Evaluate the result</h2>
                  </div>
                  <span>
                    {
                      criteria.filter(
                        (criterion) =>
                          outcomes[criterion] === "success" ||
                          outcomes[criterion] === "failure",
                      ).length
                    }
                    /{criteria.length}
                  </span>
                </header>

                <div className="feedback-criteria">
                  {(["subject", "vehicle", "scene", "quality"] as const).map(
                    (category) => {
                      const entries = criteria.filter(
                        (criterion) =>
                          feedbackCategoryFor(criterion) === category,
                      );
                      if (entries.length === 0) return null;
                      return (
                        <section key={category}>
                          <h3>{category}</h3>
                          {entries.map((criterion) => (
                            <article
                              data-outcome={outcomes[criterion] || "pending"}
                              key={criterion}
                            >
                              <div className="feedback-criterion-title">
                                <strong>{criterionLabel(criterion)}</strong>
                                {criterion === "sole-thickness" ? (
                                  <span>
                                    <ShieldCheck aria-hidden="true" size={12} />
                                    Thin or standard-low only
                                  </span>
                                ) : null}
                              </div>
                              <div
                                aria-label={`${criterionLabel(criterion)} outcome`}
                                className="feedback-outcome-buttons"
                                role="group"
                              >
                                <button
                                  aria-pressed={outcomes[criterion] === "success"}
                                  onClick={() => {
                                    setOutcomes((current) => ({
                                      ...current,
                                      [criterion]: "success",
                                    }));
                                    if (correctionCriterion === criterion) {
                                      setCorrectionCriterion(null);
                                    }
                                  }}
                                  type="button"
                                >
                                  <Check aria-hidden="true" size={13} />
                                  Success
                                </button>
                                <button
                                  aria-pressed={outcomes[criterion] === "failure"}
                                  onClick={() =>
                                    setOutcomes((current) => ({
                                      ...current,
                                      [criterion]: "failure",
                                    }))
                                  }
                                  type="button"
                                >
                                  <X aria-hidden="true" size={13} />
                                  Needs correction
                                </button>
                              </div>
                              <label>
                                <span>
                                  {outcomes[criterion] === "failure"
                                    ? "Failure notes (required)"
                                    : "Evidence notes"}
                                </span>
                                <input
                                  onChange={(event) =>
                                    setNotes((current) => ({
                                      ...current,
                                      [criterion]: event.target.value,
                                    }))
                                  }
                                  placeholder="Describe visible evidence."
                                  value={notes[criterion] ?? ""}
                                />
                              </label>
                            </article>
                          ))}
                        </section>
                      );
                    },
                  )}
                </div>

                <section className="feedback-correction-form">
                  <header>
                    <RotateCcw aria-hidden="true" size={16} />
                    <div>
                      <strong>Candidate smallest correction</strong>
                      <span>
                        Optional. This is reviewed and never applied on save.
                      </span>
                    </div>
                  </header>
                  <label>
                    <span>Failed criterion</span>
                    <select
                      onChange={(event) =>
                        setCorrectionCriterion(
                          (event.target.value as FeedbackCriterion) || null,
                        )
                      }
                      value={correctionCriterion ?? ""}
                    >
                      <option value="">No correction candidate</option>
                      {failedCriteria.map((criterion) => (
                        <option key={criterion} value={criterion}>
                          {criterionLabel(criterion)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Direct visual instruction</span>
                    <input
                      disabled={!correctionCriterion}
                      onChange={(event) =>
                        setCorrectionInstruction(event.target.value)
                      }
                      placeholder="Use directional high-contrast lighting."
                      value={correctionInstruction}
                    />
                  </label>
                  <label>
                    <span>Corrected DNA value</span>
                    <textarea
                      disabled={!correctionCriterion}
                      onChange={(event) =>
                        setCorrectionValue(event.target.value)
                      }
                      placeholder='Plain text or JSON, for example: "high contrast"'
                      value={correctionValue}
                    />
                  </label>
                </section>

                <section className="feedback-lesson-form">
                  <header>
                    <BookOpenCheck aria-hidden="true" size={16} />
                    <div>
                      <strong>Optional learning proposal</strong>
                      <span>
                        Saving a review does not record this lesson. Recording
                        is a separate explicit action.
                      </span>
                    </div>
                  </header>
                  <label>
                    <span>Criterion</span>
                    <select
                      onChange={(event) =>
                        setLessonCriterion(
                          (event.target.value as FeedbackCriterion) || null,
                        )
                      }
                      value={lessonCriterion ?? ""}
                    >
                      <option value="">No learning proposal</option>
                      {criteria.map((criterion) => (
                        <option key={criterion} value={criterion}>
                          {criterionLabel(criterion)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Evidence-based lesson</span>
                    <textarea
                      disabled={!lessonCriterion}
                      onChange={(event) =>
                        setLessonStatement(event.target.value)
                      }
                      placeholder="Side lighting preserved facial structure."
                      value={lessonStatement}
                    />
                  </label>
                  <fieldset>
                    <legend>Scope</legend>
                    {SCOPES.map((scope) => (
                      <label key={scope.value}>
                        <input
                          checked={lessonScopes.includes(scope.value)}
                          disabled={!lessonCriterion}
                          onChange={(event) =>
                            setLessonScopes((current) =>
                              event.target.checked
                                ? [...current, scope.value]
                                : current.filter(
                                    (value) => value !== scope.value,
                                  ),
                            )
                          }
                          type="checkbox"
                        />
                        <span>{scope.label}</span>
                      </label>
                    ))}
                  </fieldset>
                </section>

                <button
                  className="feedback-save-review"
                  disabled={!complete || busy === "review"}
                  onClick={() => void saveReview()}
                  type="button"
                >
                  <Save aria-hidden="true" size={15} />
                  Save complete review
                </button>
                {!complete ? (
                  <p className="feedback-completion-hint">
                    Mark every applicable criterion. Failures require notes.
                  </p>
                ) : null}
              </section>

              <aside className="feedback-learning-panel">
                <section>
                  <span className="layer-kicker">Review summary</span>
                  <h2>Proposals & evidence</h2>
                  {context.feedback ? (
                    <div className="feedback-summary-counts">
                      <span>
                        <Check aria-hidden="true" size={14} />
                        {context.feedback.successes.length} successes
                      </span>
                      <span>
                        <X aria-hidden="true" size={14} />
                        {context.feedback.failures.length} failures
                      </span>
                    </div>
                  ) : (
                    <p>Save a complete review to derive proposals.</p>
                  )}
                </section>

                {context.feedback?.smallestCorrection ? (
                  <section className="feedback-correction-proposal">
                    <span>Smallest useful correction</span>
                    <strong>{context.feedback.smallestCorrection.title}</strong>
                    <p>{context.feedback.smallestCorrection.instruction}</p>
                    <code>
                      {
                        context.feedback.smallestCorrection.operations[0]
                          ?.target.path
                      }
                    </code>
                  </section>
                ) : context.feedback?.failures.length ? (
                  <section className="feedback-correction-proposal">
                    <strong>No safe correction candidate</strong>
                    <p>
                      The review is saved, but no valid single-field mutation
                      was proposed. Edit the correction value and review again.
                    </p>
                  </section>
                ) : null}

                {context.feedback?.lockSuggestions.length ? (
                  <section className="feedback-lock-proposals">
                    <span>Successful-field locks</span>
                    <p>
                      Select only the successes that the next branch should
                      preserve.
                    </p>
                    {context.feedback.lockSuggestions.map((suggestion) => {
                      const key = addressKey(suggestion.target);
                      return (
                        <label key={key}>
                          <input
                            checked={selectedLocks.includes(key)}
                            onChange={(event) =>
                              setSelectedLocks((current) =>
                                event.target.checked
                                  ? [...current, key]
                                  : current.filter((value) => value !== key),
                              )
                            }
                            type="checkbox"
                          />
                          <span>
                            <strong>
                              {criterionLabel(suggestion.criterion)}
                            </strong>
                            <small>
                              {suggestion.recommendedLock} · {suggestion.reason}
                            </small>
                          </span>
                        </label>
                      );
                    })}
                  </section>
                ) : null}

                {context.feedback ? (
                  <section className="feedback-explicit-actions">
                    <button
                      disabled={busy === "lessons"}
                      onClick={() => void recordLessons()}
                      type="button"
                    >
                      <BookOpenCheck aria-hidden="true" size={14} />
                      Record proposed lessons
                    </button>
                    <button
                      disabled={
                        busy === "branch" ||
                        !context.feedback.smallestCorrection
                      }
                      onClick={() => void createBranch()}
                      type="button"
                    >
                      <GitBranch aria-hidden="true" size={14} />
                      Create linked next branch
                    </button>
                    {branchLabel ? (
                      <a href="/history">
                        View {branchLabel}
                        <ArrowRight aria-hidden="true" size={13} />
                      </a>
                    ) : null}
                    <p>
                      Neither action runs automatically. The parent version is
                      never overwritten.
                    </p>
                  </section>
                ) : null}

                <section className="feedback-lessons">
                  <span>Recorded lessons</span>
                  {context.lessons.length === 0 ? (
                    <p>No scoped lessons have been explicitly recorded.</p>
                  ) : (
                    context.lessons.map((lesson) => (
                      <article key={lesson.id}>
                        <div>
                          <strong>{criterionLabel(lesson.criterion)}</strong>
                          <em data-confidence={lesson.confidence.label}>
                            {lesson.confidence.label} confidence
                          </em>
                        </div>
                        <p>{lesson.statement}</p>
                        <small>
                          {lesson.scope.kind} ·{" "}
                          {lesson.confidence.observations} observations
                        </small>
                      </article>
                    ))
                  )}
                </section>
              </aside>
            </div>
          </>
        )}
      </main>
    </AppShell>
  );
}

function criterionLabel(criterion: FeedbackCriterion): string {
  return criterion
    .split("-")
    .map((word) => `${word[0]?.toUpperCase() ?? ""}${word.slice(1)}`)
    .join(" ");
}

function addressKey(address: {
  scope: string;
  path: string;
  id?: string;
}): string {
  return address.scope === "document"
    ? `document${address.path}`
    : `${address.scope}:${address.id}${address.path}`;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}
