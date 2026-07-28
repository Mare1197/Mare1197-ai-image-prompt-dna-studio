import type { ReactNode } from "react";
import {
  FolderKanban,
  History,
  ImageIcon,
  Settings,
  Sparkles,
} from "lucide-react";

const navigationItems = [
  { label: "Studio", icon: Sparkles, active: true },
  { label: "History", icon: History },
  { label: "Library", icon: ImageIcon },
  { label: "Projects", icon: FolderKanban },
];

export function AppShell({
  children,
  focusMode = false,
  onOpenStorage,
}: {
  children: ReactNode;
  focusMode?: boolean;
  onOpenStorage?: () => void;
}) {
  return (
    <div className={`app-shell${focusMode ? " app-shell-focus" : ""}`}>
      <aside className="app-sidebar">
        <a className="brand" href="/studio" aria-label="AI Image Command Center Studio">
          <span className="brand-mark" aria-hidden="true">
            <Sparkles size={19} strokeWidth={2.1} />
          </span>
          <span className="brand-name">MAGE</span>
        </a>

        <nav className="primary-nav" aria-label="Primary navigation">
          {navigationItems.map((item) => {
            const Icon = item.icon;
            return (
            <a
              className={`nav-item${item.active ? " nav-item-active" : ""}`}
              href={item.active ? "/studio" : `#${item.label.toLowerCase()}`}
              key={item.label}
              aria-current={item.active ? "page" : undefined}
            >
              <Icon aria-hidden="true" size={19} strokeWidth={1.8} />
              <span>{item.label}</span>
            </a>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            className="sidebar-settings"
            onClick={onOpenStorage}
            type="button"
            aria-label="Open storage and settings"
          >
            <Settings aria-hidden="true" size={19} />
            <span>Settings</span>
          </button>
        </div>
      </aside>
      <div className="app-content">{children}</div>
    </div>
  );
}
