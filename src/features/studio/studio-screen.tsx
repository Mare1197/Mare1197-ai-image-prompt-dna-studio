import { AppShell } from "@/components/layout/app-shell";

export function StudioScreen() {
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

        <section className="prompt-dock" aria-label="Prompt dock" data-slot="prompt-dock">
          <label className="sr-only" htmlFor="studio-prompt">Describe what you want to create</label>
          <textarea
            id="studio-prompt"
            name="prompt"
            placeholder="Describe what you want to create…"
            rows={3}
          />
          <div className="prompt-controls" role="group" aria-label="Prompt controls">
            <div className="prompt-control-group">
              <button className="dock-control" type="button">Model</button>
              <button className="dock-control" type="button">Add images</button>
              <button className="dock-control" type="button">Landscape (16:9)</button>
              <button className="dock-control" type="button">Context</button>
              <button className="dock-control" type="button">Elements</button>
            </div>
            <button className="generate-button" type="button">Generate</button>
          </div>
        </section>
      </main>
    </AppShell>
  );
}
