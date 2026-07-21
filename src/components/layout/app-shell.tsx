import type { ReactNode } from "react";

const navigationItems = [
  { label: "Studio", glyph: "✦", active: true },
  { label: "History", glyph: "◷" },
  { label: "Library", glyph: "▦" },
  { label: "Projects", glyph: "⌘" },
];

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <a className="brand" href="/studio" aria-label="AI Image Command Center Studio">
          <span aria-hidden="true">◒</span>
          <span className="brand-name">Command Center</span>
        </a>

        <nav className="primary-nav" aria-label="Primary navigation">
          {navigationItems.map((item) => (
            <a
              className={`nav-item${item.active ? " nav-item-active" : ""}`}
              href={item.active ? "/studio" : `#${item.label.toLowerCase()}`}
              key={item.label}
              aria-current={item.active ? "page" : undefined}
            >
              <span aria-hidden="true">{item.glyph}</span>
              <span>{item.label}</span>
            </a>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button className="icon-button" type="button" aria-label="Open settings">
            <span aria-hidden="true">⚙</span>
          </button>
        </div>
      </aside>
      <div className="app-content">{children}</div>
    </div>
  );
}
