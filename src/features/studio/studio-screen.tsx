"use client";

import { AppShell } from "@/components/layout/app-shell";
import { PromptDock } from "./components/prompt-dock";
import { useStudioStore } from "./studio-store";

export function StudioScreen() {
  const context = useStudioStore((state) => state.context);
  const openLayer = useStudioStore((state) => state.openLayer);
  const preparedIntent = useStudioStore((state) => state.preparedIntent);
  const preset = useStudioStore((state) => state.preset);
  const prompt = useStudioStore((state) => state.prompt);
  const referenceFiles = useStudioStore((state) => state.referenceFiles);
  const setContext = useStudioStore((state) => state.setContext);
  const setOpenLayer = useStudioStore((state) => state.setOpenLayer);
  const setPreparedIntent = useStudioStore((state) => state.setPreparedIntent);
  const setPreset = useStudioStore((state) => state.setPreset);
  const setPrompt = useStudioStore((state) => state.setPrompt);
  const setReferenceFiles = useStudioStore((state) => state.setReferenceFiles);

  return (
    <AppShell>
      <main className="studio" aria-label="Studio">
        <header className="studio-header">
          <div>
            <p className="eyebrow">Current workspace</p>
            <h1>Studio</h1>
          </div>
          <button className="quiet-button" type="button">New session</button>
        </header>

        <div className="studio-workspace">
          <section className="generation-stage" aria-labelledby="generation-stage-title">
            <div className="stage-orbit" aria-hidden="true" />
            <div className="stage-empty-state">
              <span className="empty-mark" aria-hidden="true">✦</span>
              <p className="eyebrow">Generation stage</p>
              <h2 id="generation-stage-title">Ready for your first generation</h2>
              <p>Describe an image below to begin a new creative direction.</p>
            </div>
          </section>

          <aside className="history-rail" aria-labelledby="history-title">
            <div className="rail-heading">
              <div>
                <p className="eyebrow">Local workspace</p>
                <h2 id="history-title">Recent history</h2>
              </div>
              <button className="icon-button" type="button" aria-label="View history">↗</button>
            </div>
            <p className="history-empty">Your generated work will remain here with its prompt and context.</p>
          </aside>
        </div>

        <PromptDock
          context={context}
          openLayer={openLayer}
          preset={preset}
          prompt={prompt}
          referenceFiles={referenceFiles}
          onContextChange={setContext}
          onOpenLayerChange={setOpenLayer}
          onPreparedIntent={setPreparedIntent}
          onPresetChange={setPreset}
          onPromptChange={setPrompt}
          onReferenceFilesChange={setReferenceFiles}
        />
        {preparedIntent ? (
          <p className="intent-status" role="status">
            Local generation intent prepared. No provider call was made.
          </p>
        ) : null}
      </main>
    </AppShell>
  );
}
