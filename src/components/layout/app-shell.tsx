"use client";

import {
  Blocks,
  Boxes,
  Camera,
  Car,
  ChevronLeft,
  ChevronRight,
  Ghost,
  History,
  Home,
  ImageIcon,
  Images,
  Lightbulb,
  MapPin,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  PinOff,
  Settings,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Users,
  WandSparkles,
  Workflow,
  X,
} from "lucide-react";
import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  type WorkspaceTheme,
  useWorkspaceStore,
} from "@/features/workspace/workspace-store";

const navigationItems = [
  { label: "Home", icon: Home, href: "/studio" },
  {
    label: "Prompt Architect",
    icon: WandSparkles,
    href: "/studio#prompt-architect",
  },
  { label: "Prompt DNA", icon: Blocks, href: "/prompt-dna" },
  { label: "References", icon: Images, href: "/references" },
  { label: "Characters", icon: Users, href: "/banks?bank=character" },
  { label: "Monsters", icon: Ghost, href: "/banks?bank=creature" },
  { label: "Vehicles", icon: Car, href: "/banks?bank=vehicle" },
  { label: "Styles", icon: Palette, href: "/banks?bank=style" },
  { label: "Effects", icon: Sparkles, href: "/banks?bank=effect" },
  { label: "Locations", icon: MapPin, href: "/banks?bank=location" },
  { label: "Camera", icon: Camera, href: "/banks?bank=camera" },
  { label: "Lighting", icon: Lightbulb, href: "/banks?bank=lighting" },
  { label: "Wardrobe", icon: Shirt, href: "/banks?bank=wardrobe" },
  { label: "Presets", icon: SlidersHorizontal, href: "/presets" },
  { label: "History", icon: History, href: "/history" },
  { label: "Results", icon: ImageIcon, href: "/results" },
  { label: "Banks", icon: Boxes, href: "/banks" },
  { label: "Workflows", icon: Workflow, href: "/workflows" },
] as const;

const themeOptions: Array<{
  value: WorkspaceTheme;
  label: string;
  description: string;
}> = [
  {
    value: "graphite",
    label: "Graphite",
    description: "Teal structure, blue focus, lime generation.",
  },
  {
    value: "mage",
    label: "Mage purple",
    description: "Midnight purple with cyan and pink accents.",
  },
  {
    value: "black-green",
    label: "Black + green",
    description: "Deep black surfaces with bright green focus.",
  },
  {
    value: "high-contrast",
    label: "High contrast",
    description: "Stronger borders and maximum dark-mode clarity.",
  },
  {
    value: "light",
    label: "Clean light",
    description: "Bright neutral canvas with dark controls.",
  },
];

export type AppArea =
  | (typeof navigationItems)[number]["label"]
  | "Studio"
  | "Library"
  | "Projects";

interface AppShellProps {
  children: ReactNode;
  activeArea?: AppArea;
  focusMode?: boolean;
  onOpenStorage?: () => void;
  contextPanel?: ReactNode;
  contextPanelLabel?: string;
  onNavigate?: (area: AppArea) => void;
}

export function AppShell({
  children,
  activeArea = "Prompt Architect",
  focusMode = false,
  onOpenStorage,
  contextPanel,
  contextPanelLabel = "Workspace tools",
  onNavigate,
}: AppShellProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const hydrated = useWorkspaceStore((state) => state.hydrated);
  const hydrate = useWorkspaceStore((state) => state.hydrate);
  const navCollapsed = useWorkspaceStore((state) => state.navCollapsed);
  const contextPanelOpen = useWorkspaceStore(
    (state) => state.contextPanelOpen,
  );
  const contextPanelPinned = useWorkspaceStore(
    (state) => state.contextPanelPinned,
  );
  const contextPanelWidth = useWorkspaceStore(
    (state) => state.contextPanelWidth,
  );
  const theme = useWorkspaceStore((state) => state.theme);
  const reducedMotion = useWorkspaceStore((state) => state.reducedMotion);
  const setNavCollapsed = useWorkspaceStore(
    (state) => state.setNavCollapsed,
  );
  const setContextPanelOpen = useWorkspaceStore(
    (state) => state.setContextPanelOpen,
  );
  const setContextPanelPinned = useWorkspaceStore(
    (state) => state.setContextPanelPinned,
  );
  const setContextPanelWidth = useWorkspaceStore(
    (state) => state.setContextPanelWidth,
  );
  const setRouteScrollPosition = useWorkspaceStore(
    (state) => state.setRouteScrollPosition,
  );
  const scrollTimer = useRef<number | null>(null);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.reducedMotion = String(reducedMotion);
    return () => {
      delete document.documentElement.dataset.theme;
      delete document.documentElement.dataset.reducedMotion;
    };
  }, [reducedMotion, theme]);

  useEffect(() => {
    if (!hydrated) return;
    const routeKey = activeArea;
    const savedScrollTop =
      useWorkspaceStore.getState().routeScrollPositions[routeKey] ?? 0;
    const restoreFrame = window.requestAnimationFrame(() => {
      window.scrollTo({
        top: savedScrollTop,
        behavior: "auto",
      });
    });
    const lateRestore = window.setTimeout(() => {
      if (savedScrollTop > 0 && window.scrollY === 0) {
        window.scrollTo({ top: savedScrollTop, behavior: "auto" });
      }
    }, 300);
    const rememberScroll = () => {
      if (scrollTimer.current) window.clearTimeout(scrollTimer.current);
      scrollTimer.current = window.setTimeout(() => {
        setRouteScrollPosition(routeKey, window.scrollY);
      }, 120);
    };
    window.addEventListener("scroll", rememberScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(restoreFrame);
      window.clearTimeout(lateRestore);
      window.removeEventListener("scroll", rememberScroll);
      if (scrollTimer.current) window.clearTimeout(scrollTimer.current);
      setRouteScrollPosition(routeKey, window.scrollY);
    };
  }, [activeArea, hydrated, setRouteScrollPosition]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.altKey && event.key === "[") {
        event.preventDefault();
        setNavCollapsed(!useWorkspaceStore.getState().navCollapsed);
        return;
      }
      if (event.altKey && event.key === "\\") {
        event.preventDefault();
        setContextPanelOpen(
          !useWorkspaceStore.getState().contextPanelOpen,
        );
        return;
      }
      if (
        (event.ctrlKey || event.metaKey) &&
        event.shiftKey &&
        event.key.toLocaleLowerCase("en") === "p"
      ) {
        event.preventDefault();
        document.getElementById("studio-prompt")?.focus();
        return;
      }
      if (
        event.key === "Escape" &&
        useWorkspaceStore.getState().contextPanelOpen &&
        !useWorkspaceStore.getState().contextPanelPinned
      ) {
        setContextPanelOpen(false);
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [setContextPanelOpen, setNavCollapsed]);

  const resizePanel = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!contextPanelPinned) return;
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = contextPanelWidth;
    const handleMove = (moveEvent: PointerEvent) => {
      setContextPanelWidth(startWidth + moveEvent.clientX - startX);
    };
    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  };

  const style = {
    "--context-panel-width": `${contextPanelWidth}px`,
  } as CSSProperties;

  return (
    <div
      className={[
        "app-shell",
        navCollapsed ? "app-shell-nav-collapsed" : "",
        focusMode ? "app-shell-focus" : "",
        hydrated ? "app-shell-hydrated" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      data-context-panel={
        contextPanel && contextPanelOpen
          ? contextPanelPinned
            ? "pinned"
            : "floating"
          : "closed"
      }
      data-theme={theme}
      data-reduced-motion={reducedMotion}
      style={style}
    >
      <aside className="app-sidebar">
        <div className="app-sidebar-topline">
          <a
            className="brand"
            href="/studio"
            aria-label="AI Image Prompt DNA Studio"
          >
            <span className="brand-mark" aria-hidden="true">
              <Sparkles size={18} strokeWidth={2.1} />
            </span>
            <span className="brand-name">MAGE</span>
          </a>
          <button
            aria-keyshortcuts="Alt+["
            aria-label={
              navCollapsed ? "Expand navigation" : "Collapse navigation"
            }
            className="nav-collapse-button"
            onClick={() => setNavCollapsed(!navCollapsed)}
            title={
              navCollapsed
                ? "Expand navigation (Alt+[)"
                : "Collapse navigation (Alt+[)"
            }
            type="button"
          >
            {navCollapsed ? (
              <ChevronRight aria-hidden="true" size={15} />
            ) : (
              <ChevronLeft aria-hidden="true" size={15} />
            )}
          </button>
        </div>

        <nav className="primary-nav" aria-label="Primary navigation">
          {navigationItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.label === activeArea ||
              (activeArea === "Studio" &&
                item.label === "Prompt Architect") ||
              (activeArea === "Library" && item.label === "Results");
            return (
              <a
                className={`nav-item${active ? " nav-item-active" : ""}`}
                href={item.href}
                key={item.label}
                aria-current={active ? "page" : undefined}
                onClick={(event) => {
                  if (!onNavigate) return;
                  event.preventDefault();
                  onNavigate(item.label);
                }}
                title={navCollapsed ? item.label : undefined}
              >
                <Icon aria-hidden="true" size={18} strokeWidth={1.8} />
                <span>{item.label}</span>
              </a>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          {contextPanel ? (
            <button
              aria-keyshortcuts="Alt+\\"
              aria-label={
                contextPanelOpen
                  ? `Hide ${contextPanelLabel}`
                  : `Show ${contextPanelLabel}`
              }
              aria-pressed={contextPanelOpen}
              className="sidebar-settings"
              onClick={() => setContextPanelOpen(!contextPanelOpen)}
              title={`${contextPanelOpen ? "Hide" : "Show"} ${contextPanelLabel} (Alt+\\)`}
              type="button"
            >
              {contextPanelOpen ? (
                <PanelLeftClose aria-hidden="true" size={18} />
              ) : (
                <PanelLeftOpen aria-hidden="true" size={18} />
              )}
              <span>Panel</span>
            </button>
          ) : null}
          {onOpenStorage ? (
            <button
              className="sidebar-settings"
              onClick={onOpenStorage}
              type="button"
              aria-label="Open storage and recovery"
              title={navCollapsed ? "Storage and recovery" : undefined}
            >
              <Boxes aria-hidden="true" size={18} />
              <span>Storage</span>
            </button>
          ) : null}
          <button
            aria-expanded={settingsOpen}
            aria-label="Open workspace settings"
            className="sidebar-settings"
            onClick={() => setSettingsOpen((open) => !open)}
            title={navCollapsed ? "Workspace settings" : undefined}
            type="button"
          >
            <Settings aria-hidden="true" size={18} />
            <span>Settings</span>
          </button>
        </div>
      </aside>

      {contextPanel && contextPanelOpen ? (
        <aside
          aria-label={contextPanelLabel}
          className="workspace-context-panel"
          data-pinned={contextPanelPinned}
        >
          <header className="workspace-context-header">
            <div>
              <span>Context</span>
              <strong>{contextPanelLabel}</strong>
            </div>
            <div>
              <button
                aria-label={
                  contextPanelPinned
                    ? `Unpin ${contextPanelLabel}`
                    : `Pin ${contextPanelLabel}`
                }
                aria-pressed={contextPanelPinned}
                onClick={() =>
                  setContextPanelPinned(!contextPanelPinned)
                }
                title={
                  contextPanelPinned
                    ? "Float this panel"
                    : "Pin this panel"
                }
                type="button"
              >
                {contextPanelPinned ? (
                  <PinOff aria-hidden="true" size={15} />
                ) : (
                  <Pin aria-hidden="true" size={15} />
                )}
              </button>
              <button
                aria-label={`Close ${contextPanelLabel}`}
                onClick={() => setContextPanelOpen(false)}
                type="button"
              >
                <X aria-hidden="true" size={15} />
              </button>
            </div>
          </header>
          <div className="workspace-context-scroll">{contextPanel}</div>
          {contextPanelPinned ? (
            <div
              aria-label={`Resize ${contextPanelLabel}`}
              aria-orientation="vertical"
              aria-valuemax={520}
              aria-valuemin={232}
              aria-valuenow={contextPanelWidth}
              className="workspace-context-resizer"
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft") {
                  event.preventDefault();
                  setContextPanelWidth(contextPanelWidth - 16);
                } else if (event.key === "ArrowRight") {
                  event.preventDefault();
                  setContextPanelWidth(contextPanelWidth + 16);
                } else if (event.key === "Home") {
                  event.preventDefault();
                  setContextPanelWidth(232);
                } else if (event.key === "End") {
                  event.preventDefault();
                  setContextPanelWidth(520);
                }
              }}
              onPointerDown={resizePanel}
              role="separator"
              tabIndex={0}
            />
          ) : null}
        </aside>
      ) : null}

      <div className="app-content">{children}</div>

      {settingsOpen ? (
        <WorkspaceSettings
          onClose={() => setSettingsOpen(false)}
          onOpenStorage={onOpenStorage}
        />
      ) : null}
    </div>
  );
}

function WorkspaceSettings({
  onClose,
  onOpenStorage,
}: {
  onClose: () => void;
  onOpenStorage?: () => void;
}) {
  const theme = useWorkspaceStore((state) => state.theme);
  const reducedMotion = useWorkspaceStore((state) => state.reducedMotion);
  const setTheme = useWorkspaceStore((state) => state.setTheme);
  const setReducedMotion = useWorkspaceStore(
    (state) => state.setReducedMotion,
  );

  return (
    <section
      aria-label="Workspace settings"
      className="workspace-settings-panel"
      role="dialog"
    >
      <header>
        <div>
          <span>Appearance</span>
          <h2>Workspace settings</h2>
        </div>
        <button
          aria-label="Close workspace settings"
          onClick={onClose}
          type="button"
        >
          <X aria-hidden="true" size={16} />
        </button>
      </header>
      <fieldset className="theme-picker">
        <legend>Theme</legend>
        {themeOptions.map((option) => (
          <label key={option.value}>
            <input
              checked={theme === option.value}
              name="workspace-theme"
              onChange={() => setTheme(option.value)}
              type="radio"
              value={option.value}
            />
            <span aria-hidden="true" data-theme-swatch={option.value} />
            <span>
              <strong>{option.label}</strong>
              <small>{option.description}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <label className="motion-setting">
        <input
          checked={reducedMotion}
          onChange={(event) => setReducedMotion(event.target.checked)}
          type="checkbox"
        />
        <span>
          <strong>Reduce motion</strong>
          <small>Uses opacity-only transitions and stops ambient motion.</small>
        </span>
      </label>
      <p className="workspace-shortcuts">
        <strong>Keyboard</strong>
        <span>Alt+[ navigation · Alt+\ panel · Ctrl+Shift+P prompt</span>
      </p>
      {onOpenStorage ? (
        <button
          className="workspace-settings-storage"
          onClick={() => {
            onClose();
            onOpenStorage();
          }}
          type="button"
        >
          Open storage & recovery
        </button>
      ) : null}
    </section>
  );
}
