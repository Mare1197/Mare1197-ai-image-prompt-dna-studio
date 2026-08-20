"use client";

import { AppShell } from "@/components/layout/app-shell";
import {
  Ban,
  Check,
  ChevronsUpDown,
  LockKeyhole,
  PanelLeft,
  Pin,
  Sparkles,
} from "lucide-react";

export function DesignLabScreen() {
  return (
    <AppShell
      activeArea="Home"
      contextPanel={<DesignLabOutline />}
      contextPanelLabel="Design showcase"
    >
      <main className="design-lab" aria-labelledby="design-lab-title">
        <header className="design-lab-header">
          <div>
            <p className="eyebrow">Implementation-aligned UI study</p>
            <h1 id="design-lab-title">Workspace design showcase</h1>
            <p>
              Desktop and narrow compositions for the persistent shell, prompt
              dock, contextual tools, and modular bank interactions.
            </p>
          </div>
          <nav aria-label="Showcase destinations">
            <a href="/studio">Open Studio</a>
            <a href="/banks">Open Banks</a>
          </nav>
        </header>

        <section className="design-lab-section" id="desktop-shell">
          <div className="design-lab-section-heading">
            <div>
              <span>01</span>
              <h2>Desktop workspace anatomy</h2>
            </div>
            <p>
              A compact permanent rail, resizable contextual panel, uninterrupted
              center canvas, and a bottom prompt surface slightly left of center.
            </p>
          </div>
          <div className="design-frame design-frame-desktop">
            <div className="design-mini-nav" aria-label="Compact navigation">
              <i />
              {Array.from({ length: 8 }, (_, index) => (
                <span key={index} data-active={index === 1} />
              ))}
            </div>
            <div className="design-mini-context">
              <header>
                <span>Prompt Architect</span>
                <Pin size={11} />
              </header>
              <b />
              <b />
              <b />
              <div />
              <div />
            </div>
            <div className="design-mini-stage">
              <header>
                <span />
                <span />
                <span />
              </header>
              <div className="design-mini-canvas">
                <Sparkles aria-hidden="true" size={22} />
                <strong>Center creation workspace</strong>
                <small>No permanent right inspector</small>
              </div>
              <div className="design-mini-dock">
                <ChevronsUpDown aria-hidden="true" size={13} />
                <span>Raw prompt + proposal-first actions</span>
                <div>
                  <i />
                  <i />
                  <i />
                  <b />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="design-lab-section" id="narrow-shell">
          <div className="design-lab-section-heading">
            <div>
              <span>02</span>
              <h2>Narrow and touch layout</h2>
            </div>
            <p>
              The contextual panel becomes a reversible overlay, the dock enters
              document flow, and the navigation becomes a scrollable bottom rail.
            </p>
          </div>
          <div className="design-narrow-row">
            <div className="design-frame design-frame-mobile">
              <div className="design-mobile-header">
                <i />
                <span />
                <span />
              </div>
              <div className="design-mobile-canvas">
                <Sparkles aria-hidden="true" size={18} />
              </div>
              <div className="design-mobile-dock">
                <b />
                <span />
                <span />
                <div />
              </div>
              <div className="design-mobile-nav">
                {Array.from({ length: 5 }, (_, index) => (
                  <i key={index} data-active={index === 1} />
                ))}
              </div>
            </div>
            <div className="design-narrow-notes">
              <article>
                <PanelLeft aria-hidden="true" size={17} />
                <div>
                  <h3>Context on demand</h3>
                  <p>
                    Category and Prompt DNA tools float over the canvas and close
                    with Escape; pinning returns on wider layouts.
                  </p>
                </div>
              </article>
              <article>
                <ChevronsUpDown aria-hidden="true" size={17} />
                <div>
                  <h3>Dock keeps priority</h3>
                  <p>
                    Collapse preserves screen space. Keyboard and pointer resizing
                    share the same persisted height.
                  </p>
                </div>
              </article>
            </div>
          </div>
        </section>

        <section className="design-lab-section" id="states">
          <div className="design-lab-section-heading">
            <div>
              <span>03</span>
              <h2>Interaction-state language</h2>
            </div>
            <p>
              Selection state is communicated with text and iconography, not
              color alone. Prompt changes remain staged until explicitly applied.
            </p>
          </div>
          <div className="design-state-grid">
            <article data-state="selected">
              <Check aria-hidden="true" size={16} />
              <strong>Selected</strong>
              <p>Normal click adds or removes an entry from the active set.</p>
            </article>
            <article data-state="locked">
              <LockKeyhole aria-hidden="true" size={16} />
              <strong>Locked</strong>
              <p>Modifier-click marks a persistent lock state in the workspace.</p>
            </article>
            <article data-state="excluded">
              <Ban aria-hidden="true" size={16} />
              <strong>Excluded</strong>
              <p>Right-click or an accessible action records an exclusion.</p>
            </article>
            <article data-state="proposal">
              <Sparkles aria-hidden="true" size={16} />
              <strong>Proposal ready</strong>
              <p>Rewrite, Improve, Build, Reframe, and Repair require Apply.</p>
            </article>
          </div>
        </section>

        <section className="design-lab-section" id="themes">
          <div className="design-lab-section-heading">
            <div>
              <span>04</span>
              <h2>Theme and motion matrix</h2>
            </div>
            <p>
              Five persisted themes share the same semantic hierarchy. Reduced
              motion converts transitions to near-instant opacity changes.
            </p>
          </div>
          <div className="design-theme-strip">
            {[
              ["graphite", "Graphite"],
              ["mage", "Mage purple"],
              ["black-green", "Black + green"],
              ["high-contrast", "High contrast"],
              ["light", "Clean light"],
            ].map(([theme, label]) => (
              <article key={theme} data-showcase-theme={theme}>
                <div>
                  <i />
                  <i />
                  <i />
                </div>
                <strong>{label}</strong>
              </article>
            ))}
          </div>
        </section>
      </main>
    </AppShell>
  );
}

function DesignLabOutline() {
  return (
    <nav className="design-lab-outline" aria-label="Design showcase sections">
      <p>
        These studies mirror the implemented components rather than a separate
        visual prototype.
      </p>
      <a href="#desktop-shell">
        <span>01</span>
        Desktop shell
      </a>
      <a href="#narrow-shell">
        <span>02</span>
        Narrow shell
      </a>
      <a href="#states">
        <span>03</span>
        Interaction states
      </a>
      <a href="#themes">
        <span>04</span>
        Theme matrix
      </a>
    </nav>
  );
}
