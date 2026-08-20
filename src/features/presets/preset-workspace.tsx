"use client";

import { AppShell } from "@/components/layout/app-shell";
import type { DnaAddress, DnaFieldPath } from "@studio/prompt-dna";
import type { JsonValue } from "@studio/shared-types";
import {
  ArrowRight,
  Check,
  Download,
  FileInput,
  Layers3,
  LoaderCircle,
  LockKeyhole,
  Save,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  indexedDbPresetWorkspaceSource,
  type PresetPreview,
  type PresetWorkspaceSnapshot,
  type PresetWorkspaceSource,
} from "./preset-workspace-source";

const FIELD_OPTIONS: Array<{
  path: DnaFieldPath;
  label: string;
  help: string;
}> = [
  {
    path: "/camera/angle",
    label: "Camera angle",
    help: "Plain text, for example: low angle",
  },
  {
    path: "/camera/lens",
    label: "Camera lens",
    help: "Plain text, for example: 85mm",
  },
  {
    path: "/composition/framing",
    label: "Composition framing",
    help: "Plain text, for example: full body",
  },
  {
    path: "/lighting/contrast",
    label: "Lighting contrast",
    help: "Plain text, for example: controlled high contrast",
  },
  {
    path: "/lighting/direction",
    label: "Lighting direction",
    help: "Plain text, for example: side key",
  },
  {
    path: "/environment/description",
    label: "Environment",
    help: "Plain text describing the location",
  },
  {
    path: "/mood/description",
    label: "Mood",
    help: "Plain text describing the atmosphere",
  },
  {
    path: "/palette/colors",
    label: "Palette colors",
    help: 'JSON array, for example: ["violet", "cyan"]',
  },
  {
    path: "/styles",
    label: "Style selections",
    help: "JSON array of structured style selections",
  },
  {
    path: "/effects",
    label: "Effect selections",
    help: "JSON array of structured effect selections",
  },
];

const EMPTY_SNAPSHOT: PresetWorkspaceSnapshot = {
  activeDna: null,
  presets: [],
  recipes: [],
};

export function PresetWorkspace({
  source = indexedDbPresetWorkspaceSource,
}: {
  source?: PresetWorkspaceSource;
}) {
  const [snapshot, setSnapshot] =
    useState<PresetWorkspaceSnapshot>(EMPTY_SNAPSHOT);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [preview, setPreview] = useState<PresetPreview | null>(null);
  const [presetName, setPresetName] = useState("");
  const [presetDescription, setPresetDescription] = useState("");
  const [presetTags, setPresetTags] = useState("");
  const [fieldPath, setFieldPath] = useState<DnaFieldPath>(
    FIELD_OPTIONS[0].path,
  );
  const [fieldValue, setFieldValue] = useState("");
  const [recipeName, setRecipeName] = useState("");
  const [recipeDescription, setRecipeDescription] = useState("");
  const [recipePresetIds, setRecipePresetIds] = useState<string[]>([]);
  const [transferText, setTransferText] = useState("");

  useEffect(() => {
    let cancelled = false;
    void source
      .load()
      .then((loaded) => {
        if (!cancelled) setSnapshot(loaded);
      })
      .catch((error) => {
        if (!cancelled) setMessage(errorMessage(error, "Presets could not load."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [source]);

  const selectedField = useMemo(
    () => FIELD_OPTIONS.find((option) => option.path === fieldPath)!,
    [fieldPath],
  );

  const refresh = async () => {
    setSnapshot(await source.load());
  };

  const createPreset = async () => {
    setBusy("create-preset");
    setMessage(null);
    try {
      const target: DnaAddress = { scope: "document", path: fieldPath };
      await source.createPreset({
        name: presetName,
        description: presetDescription,
        tags: presetTags.split(","),
        target,
        operation: {
          op: "set",
          target,
          value: parseFieldValue(fieldValue),
        },
      });
      await refresh();
      setPresetName("");
      setPresetDescription("");
      setPresetTags("");
      setFieldValue("");
      setMessage("Preset saved. Preview it before applying any change.");
    } catch (error) {
      setMessage(errorMessage(error, "Preset could not be saved."));
    } finally {
      setBusy(null);
    }
  };

  const createRecipe = async () => {
    setBusy("create-recipe");
    setMessage(null);
    try {
      await source.createRecipe({
        name: recipeName,
        description: recipeDescription,
        presetIds: recipePresetIds,
      });
      await refresh();
      setRecipeName("");
      setRecipeDescription("");
      setRecipePresetIds([]);
      setMessage("Recipe saved. Its steps remain independently editable.");
    } catch (error) {
      setMessage(errorMessage(error, "Recipe could not be saved."));
    } finally {
      setBusy(null);
    }
  };

  const showPreview = async (kind: "preset" | "recipe", id: string) => {
    setBusy(`preview:${id}`);
    setMessage(null);
    try {
      setPreview(
        kind === "preset"
          ? await source.previewPreset(id)
          : await source.previewRecipe(id),
      );
    } catch (error) {
      setMessage(errorMessage(error, "The preview could not be created."));
    } finally {
      setBusy(null);
    }
  };

  const applyPreview = async () => {
    if (!preview) return;
    setBusy("apply");
    setMessage(null);
    try {
      const dna = await source.applyPreview(preview);
      await refresh();
      setPreview(null);
      setMessage(
        `Applied only the reviewed fields to ${dna.goal.title || "the active Prompt DNA"}.`,
      );
    } catch (error) {
      setMessage(errorMessage(error, "The reviewed changes were not applied."));
    } finally {
      setBusy(null);
    }
  };

  const exportLibrary = async () => {
    setBusy("export");
    try {
      const serialized = await source.exportLibrary();
      setTransferText(serialized);
      setMessage("Preset library exported as validated JSON.");
    } catch (error) {
      setMessage(errorMessage(error, "Preset export failed."));
    } finally {
      setBusy(null);
    }
  };

  const importLibrary = async () => {
    setBusy("import");
    setMessage(null);
    try {
      setSnapshot(await source.importLibrary(transferText));
      setPreview(null);
      setMessage("Validated presets and recipes were imported.");
    } catch (error) {
      setMessage(errorMessage(error, "Preset import failed."));
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <AppShell activeArea="Presets">
        <main className="preset-workspace preset-workspace-loading" role="status">
          <LoaderCircle aria-hidden="true" className="spin" size={24} />
          <strong>Loading preset library</strong>
        </main>
      </AppShell>
    );
  }

  return (
    <AppShell activeArea="Presets">
      <main className="preset-workspace" aria-labelledby="preset-title">
        <header className="preset-workspace-header">
          <div>
            <p className="eyebrow">Lock-aware reusable direction</p>
            <h1 id="preset-title">Presets & recipes</h1>
            <p>
              Save small Prompt DNA changes, combine them into ordered recipes,
              and inspect every affected field before applying.
            </p>
          </div>
          <div className="preset-active-dna" data-ready={Boolean(snapshot.activeDna)}>
            <Sparkles aria-hidden="true" size={16} />
            <span>
              <small>Active Prompt DNA</small>
              <strong>
                {snapshot.activeDna
                  ? snapshot.activeDna.goal.title || snapshot.activeDna.id
                  : "Not available"}
              </strong>
            </span>
            {snapshot.activeDna ? (
              <em>{snapshot.activeDna.directives.length} directives</em>
            ) : (
              <a href="/prompt-dna">Open workspace</a>
            )}
          </div>
        </header>

        {message ? (
          <p className="preset-message" role="status">
            {message}
          </p>
        ) : null}

        <div className="preset-workspace-grid">
          <section className="preset-panel" aria-labelledby="create-preset-title">
            <header>
              <SlidersHorizontal aria-hidden="true" size={18} />
              <div>
                <span className="layer-kicker">One controlled change</span>
                <h2 id="create-preset-title">Create preset</h2>
              </div>
            </header>
            <div className="preset-form">
              <label>
                <span>Name</span>
                <input
                  maxLength={256}
                  onChange={(event) => setPresetName(event.target.value)}
                  placeholder="Cyan side light"
                  value={presetName}
                />
              </label>
              <label>
                <span>Description</span>
                <textarea
                  maxLength={4000}
                  onChange={(event) =>
                    setPresetDescription(event.target.value)
                  }
                  placeholder="Explain when this direction is useful."
                  value={presetDescription}
                />
              </label>
              <label>
                <span>Prompt DNA field</span>
                <select
                  onChange={(event) =>
                    setFieldPath(event.target.value as DnaFieldPath)
                  }
                  value={fieldPath}
                >
                  {FIELD_OPTIONS.map((option) => (
                    <option key={option.path} value={option.path}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <small>{selectedField.help}</small>
              </label>
              <label>
                <span>Value</span>
                <textarea
                  aria-label="Preset field value"
                  onChange={(event) => setFieldValue(event.target.value)}
                  placeholder="Plain text or valid JSON"
                  value={fieldValue}
                />
              </label>
              <label>
                <span>Tags</span>
                <input
                  onChange={(event) => setPresetTags(event.target.value)}
                  placeholder="editorial, lighting"
                  value={presetTags}
                />
              </label>
              <button
                className="preset-primary-action"
                disabled={
                  busy === "create-preset" ||
                  !presetName.trim() ||
                  !fieldValue.trim()
                }
                onClick={() => void createPreset()}
                type="button"
              >
                <Save aria-hidden="true" size={15} />
                Save preset
              </button>
            </div>
          </section>

          <section className="preset-panel" aria-labelledby="library-title">
            <header>
              <Layers3 aria-hidden="true" size={18} />
              <div>
                <span className="layer-kicker">Reusable partial DNA</span>
                <h2 id="library-title">Preset library</h2>
              </div>
              <span className="preset-count">{snapshot.presets.length}</span>
            </header>
            {snapshot.presets.length === 0 ? (
              <p className="preset-empty">
                No structured presets yet. Result-derived prompt packs are kept
                separately until converted into a DNA preset.
              </p>
            ) : (
              <div className="preset-card-list">
                {snapshot.presets.map((preset) => (
                  <article className="preset-card" key={preset.id}>
                    <div>
                      <strong>{preset.name}</strong>
                      <span>{preset.description || "No description"}</span>
                    </div>
                    <code>{formatAddress(preset.targets[0])}</code>
                    <div className="preset-tags">
                      {preset.tags.map((tag) => (
                        <span key={tag}>{tag}</span>
                      ))}
                    </div>
                    <button
                      disabled={busy === `preview:${preset.id}`}
                      onClick={() => void showPreview("preset", preset.id)}
                      type="button"
                    >
                      Preview changes
                      <ArrowRight aria-hidden="true" size={14} />
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="preset-panel preset-recipe-panel" aria-labelledby="recipe-title">
            <header>
              <Sparkles aria-hidden="true" size={18} />
              <div>
                <span className="layer-kicker">Ordered composition</span>
                <h2 id="recipe-title">Compose recipe</h2>
              </div>
            </header>
            <div className="preset-form">
              <label>
                <span>Name</span>
                <input
                  onChange={(event) => setRecipeName(event.target.value)}
                  placeholder="Editorial night campaign"
                  value={recipeName}
                />
              </label>
              <label>
                <span>Description</span>
                <textarea
                  onChange={(event) =>
                    setRecipeDescription(event.target.value)
                  }
                  placeholder="Describe the combined direction."
                  value={recipeDescription}
                />
              </label>
              <fieldset className="recipe-steps">
                <legend>Enabled preset steps</legend>
                {snapshot.presets.length === 0 ? (
                  <p>Create presets before composing a recipe.</p>
                ) : (
                  snapshot.presets.map((preset, index) => (
                    <label key={preset.id}>
                      <input
                        checked={recipePresetIds.includes(preset.id)}
                        onChange={(event) =>
                          setRecipePresetIds((current) =>
                            event.target.checked
                              ? [...current, preset.id]
                              : current.filter((id) => id !== preset.id),
                          )
                        }
                        type="checkbox"
                      />
                      <span>
                        <b>{index + 1}</b>
                        <span>{preset.name}</span>
                      </span>
                    </label>
                  ))
                )}
              </fieldset>
              <button
                className="preset-primary-action"
                disabled={
                  busy === "create-recipe" ||
                  !recipeName.trim() ||
                  recipePresetIds.length === 0
                }
                onClick={() => void createRecipe()}
                type="button"
              >
                <Save aria-hidden="true" size={15} />
                Save recipe
              </button>
            </div>
            {snapshot.recipes.length > 0 ? (
              <div className="recipe-list" aria-label="Saved recipes">
                {snapshot.recipes.map((recipe) => (
                  <article key={recipe.id}>
                    <div>
                      <strong>{recipe.name}</strong>
                      <span>{recipe.steps.length} enabled steps</span>
                    </div>
                    <button
                      onClick={() => void showPreview("recipe", recipe.id)}
                      type="button"
                    >
                      Preview recipe
                    </button>
                  </article>
                ))}
              </div>
            ) : null}
          </section>

          <section className="preset-panel preset-transfer-panel" aria-labelledby="transfer-title">
            <header>
              <FileInput aria-hidden="true" size={18} />
              <div>
                <span className="layer-kicker">Validated portability</span>
                <h2 id="transfer-title">Import & export</h2>
              </div>
            </header>
            <textarea
              aria-label="Preset library JSON"
              onChange={(event) => setTransferText(event.target.value)}
              placeholder="Exported preset library JSON appears here. Paste a library to validate and import."
              value={transferText}
            />
            <div>
              <button
                disabled={busy === "export"}
                onClick={() => void exportLibrary()}
                type="button"
              >
                <Download aria-hidden="true" size={14} />
                Export JSON
              </button>
              <button
                disabled={busy === "import" || !transferText.trim()}
                onClick={() => void importLibrary()}
                type="button"
              >
                <FileInput aria-hidden="true" size={14} />
                Validate & import
              </button>
            </div>
          </section>
        </div>

        {preview ? (
          <aside
            aria-labelledby="preset-preview-title"
            className="preset-preview-panel"
          >
            <header>
              <div>
                <span className="layer-kicker">Review before mutation</span>
                <h2 id="preset-preview-title">{preview.name}</h2>
              </div>
              <button onClick={() => setPreview(null)} type="button">
                Close preview
              </button>
            </header>
            <div className="preset-preview-summary">
              <span>
                <Check aria-hidden="true" size={15} />
                {preview.result.appliedOperations.length} applicable
              </span>
              <span>
                <LockKeyhole aria-hidden="true" size={15} />
                {
                  preview.result.issues.filter(
                    (issue) => issue.code === "exact-lock-preserved",
                  ).length
                }{" "}
                exact locks preserved
              </span>
            </div>
            <div className="preset-preview-changes">
              {preview.result.appliedOperations.flatMap((entry) =>
                entry.changes.map((change) => (
                  <article key={`${entry.operationIndex}:${formatAddress(change.target)}`}>
                    <code>{formatAddress(change.target)}</code>
                    <div>
                      <span>{formatValue(change.before)}</span>
                      <ArrowRight aria-hidden="true" size={14} />
                      <strong>{formatValue(change.after)}</strong>
                    </div>
                  </article>
                )),
              )}
            </div>
            {preview.result.issues.length > 0 ? (
              <ul className="preset-preview-issues">
                {preview.result.issues.map((issue) => (
                  <li key={`${issue.presetId}:${issue.operationIndex}:${issue.code}`}>
                    <strong>{issue.code.replaceAll("-", " ")}</strong>
                    <span>{issue.message}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            <button
              className="preset-apply-action"
              disabled={busy === "apply" || !preview.result.applied}
              onClick={() => void applyPreview()}
              type="button"
            >
              Apply reviewed changes
            </button>
            <p>
              Applying never changes unrelated fields and never bypasses an
              exact lock.
            </p>
          </aside>
        ) : null}
      </main>
    </AppShell>
  );
}

function parseFieldValue(value: string): JsonValue {
  const normalized = value.trim();
  if (!normalized) throw new Error("Preset value is required.");
  if (
    normalized.startsWith("{") ||
    normalized.startsWith("[") ||
    normalized.startsWith('"') ||
    /^(?:true|false|null|-?\d)/.test(normalized)
  ) {
    try {
      return JSON.parse(normalized) as JsonValue;
    } catch {
      if (normalized.startsWith("{") || normalized.startsWith("[")) {
        throw new Error("Structured preset values must be valid JSON.");
      }
    }
  }
  return normalized;
}

function formatAddress(address: DnaAddress): string {
  return address.scope === "document"
    ? address.path
    : `${address.scope}:${address.id}${address.path}`;
}

function formatValue(value: unknown): string {
  if (value === undefined) return "not set";
  if (typeof value === "string") return value || "empty";
  return JSON.stringify(value);
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}
