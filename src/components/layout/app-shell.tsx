import type { ReactNode } from "react";
import {
  FolderKanban,
  History,
  ImageIcon,
  Settings,
  Sparkles,
} from "lucide-react";

const navigationItems = [
  { label: "Studio", icon: Sparkles, href: "/studio" },
  { label: "History", icon: History, href: "/history" },
  { label: "Library", icon: ImageIcon, href: "/library" },
  { label: "Projects", icon: FolderKanban, href: "/projects" },
] as const;

export type AppArea = "Studio" | "History" | "Library" | "Projects";

export function AppShell({
  children,
  activeArea = "Studio",
  focusMode = false,
  onOpenStorage,
}: {
  children: ReactNode;
  activeArea?: AppArea;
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
            const active = item.label === activeArea;
            return (
            <a
              className={`nav-item${active ? " nav-item-active" : ""}`}
              href={item.href}
              key={item.label}
              aria-current={active ? "page" : undefined}
            >
              <Icon aria-hidden="true" size={19} strokeWidth={1.8} />
              <span>{item.label}</span>
            </a>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          {onOpenStorage ? (
            <button
              className="sidebar-settings"
              onClick={onOpenStorage}
              type="button"
              aria-label="Open storage and settings"
            >
              <Settings aria-hidden="true" size={19} />
              <span>Settings</span>
            </button>
          ) : (
            <a
              className="sidebar-settings"
              href="/studio"
              aria-label="Open Studio settings"
            >
              <Settings aria-hidden="true" size={19} />
              <span>Settings</span>
            </a>
          )}
        </div>
      </aside>
      <div className="app-content">{children}</div>
    </div>
  );
}
