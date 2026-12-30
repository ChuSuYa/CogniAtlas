import { useEffect, useState } from 'react';
import {
  Search,
  Sun,
  Moon,
  Volume2,
  VolumeX,
  Focus,
  Minus,
  Square,
  Copy,
  X,
  Globe,
} from 'lucide-react';
import { t as getT } from '../app/i18n';
import { useAppStore } from '../app/store';
import {
  closeWindow,
  isTauriRuntime,
  isWindowMaximized,
  minimizeWindow,
  startWindowResizeDragging,
  subscribeWindowResized,
  toggleMaximizeWindow,
  type ResizeDirection,
} from '../native/tauriBridge';
import { soundEngine } from '../audio/SoundEngine';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

interface TitleBarProps {
  breadcrumbs: BreadcrumbItem[];
  onNavigateSea: () => void;
}

const RESIZE_ZONES: Array<{ className: string; dir: ResizeDirection }> = [
  { className: 'resize-n', dir: 'North' },
  { className: 'resize-s', dir: 'South' },
  { className: 'resize-e', dir: 'East' },
  { className: 'resize-w', dir: 'West' },
  { className: 'resize-nw', dir: 'NorthWest' },
  { className: 'resize-ne', dir: 'NorthEast' },
  { className: 'resize-sw', dir: 'SouthWest' },
  { className: 'resize-se', dir: 'SouthEast' },
];

/**
 * 44px frameless editorial TitleBar:
 * - Single-language pure brand mark (知域 in zh / CogniAtlas in en)
 * - Clean 2-tab switch: Star Sea | My Atlas (Graph tab removed per user request)
 * - Global instant zh/en language switcher
 * - Search icon trigger only on sub-pages (Star Sea features the main Floating Omni-Search Dock)
 */
export function TitleBar({ breadcrumbs, onNavigateSea }: TitleBarProps) {
  const theme = useAppStore((s) => s.theme);
  const locale = useAppStore((s) => s.locale);
  const soundEnabled = useAppStore((s) => s.soundEnabled);
  const focusMode = useAppStore((s) => s.focusMode);
  const view = useAppStore((s) => s.route.view);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const toggleLocale = useAppStore((s) => s.toggleLocale);
  const toggleSound = useAppStore((s) => s.toggleSound);
  const toggleFocusMode = useAppStore((s) => s.toggleFocusMode);
  const setSearchOpen = useAppStore((s) => s.setSearchOpen);
  const goToAtlas = useAppStore((s) => s.goToAtlas);

  const dict = getT(locale);
  const [maximized, setMaximized] = useState(false);
  const [closeHovered, setCloseHovered] = useState(false);
  const inTauri = isTauriRuntime();

  useEffect(() => {
    if (!inTauri) return;
    let active = true;
    const sync = () => {
      void isWindowMaximized().then((v) => {
        if (active) setMaximized(v);
      });
    };
    sync();
    let unlisten: (() => void) | undefined;
    void subscribeWindowResized(sync).then((fn) => {
      unlisten = fn;
    });
    return () => {
      active = false;
      unlisten?.();
    };
  }, [inTauri]);

  const handleDoubleClickBar = (e: React.MouseEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (inTauri) {
      void toggleMaximizeWindow().then(setMaximized);
    }
  };

  return (
    <>
      {inTauri &&
        !maximized &&
        RESIZE_ZONES.map((z) => (
          <div
            key={z.dir}
            className={`resize-handle ${z.className}`}
            onMouseDown={(e) => {
              e.preventDefault();
              void startWindowResizeDragging(z.dir);
            }}
          />
        ))}

      <header
        data-tauri-drag-region=""
        onDoubleClick={handleDoubleClickBar}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          height: 'var(--titlebar-h)',
          zIndex: 'var(--z-titlebar)',
          display: 'grid',
          gridTemplateColumns: 'auto minmax(0, 1fr) auto',
          alignItems: 'center',
          gap: 8,
          paddingLeft: 20,
          paddingRight: inTauri ? 0 : 12,
          backgroundColor: 'color-mix(in srgb, var(--bg) 78%, transparent)',
          borderBottom: '1px solid var(--line)',
        }}
      >
        {/* Left: Pure Single-Language Brand Wordmark */}
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick(0);
            onNavigateSea();
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '4px 8px 4px 0',
          }}
          aria-label={dict.nav.homeAria}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              backgroundColor: 'var(--accent)',
            }}
          />
          <span
            style={{
              fontSize: 15.5,
              fontWeight: 600,
              letterSpacing: locale === 'zh' ? '0.06em' : '0.02em',
              color: 'var(--text-1)',
            }}
          >
            {dict.brand}
          </span>
        </button>

        {/* Center: Breadcrumbs */}
        <nav
          aria-label={dict.nav.breadcrumbAria}
          data-tauri-drag-region=""
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            minWidth: 0,
            overflow: 'hidden',
            padding: '0 10px',
            height: '100%',
          }}
        >
          {breadcrumbs.map((item, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <span
                key={`${item.label}-${idx}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}
              >
                {idx > 0 && (
                  <span className="t-meta" style={{ opacity: 0.45 }}>
                    /
                  </span>
                )}
                {item.onClick && !isLast ? (
                  <button
                    type="button"
                    className="t-meta"
                    onClick={() => {
                      soundEngine.playClick(1);
                      item.onClick?.();
                    }}
                    style={{
                      color: 'var(--text-2)',
                      transition: 'color 180ms ease',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      maxWidth: '100%',
                    }}
                  >
                    {item.label}
                  </button>
                ) : (
                  <span
                    className="t-meta"
                    style={{
                      color: isLast ? 'var(--text-1)' : 'var(--text-3)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {item.label}
                  </span>
                )}
              </span>
            );
          })}
        </nav>

        {/* Right: Floating Omni-Search Launcher, Two Primary Tabs (Star Sea / My Atlas), Language Switcher, Controls */}
        <div style={{ display: 'flex', alignItems: 'center', height: '100%', flexShrink: 0 }}>
          {/* Prominent Summonable Floating Omni-Search Trigger across ALL views (including Star Sea) */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick(2);
              setSearchOpen(true);
            }}
            title={dict.nav.searchTriggerTitle}
            aria-label={dict.nav.searchTriggerTitle}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              height: 27,
              padding: '0 12px',
              marginRight: 10,
              borderRadius: 'var(--radius-pill)',
              border: '1px solid color-mix(in srgb, var(--accent) 42%, var(--line-strong))',
              backgroundColor: 'color-mix(in srgb, var(--accent) 7%, var(--surface-solid))',
              color: 'var(--text-1)',
              fontSize: 12,
              fontWeight: 500,
              transition: 'border-color 180ms ease, background-color 180ms ease',
            }}
          >
            <Search size={13} strokeWidth={1.8} style={{ color: 'var(--accent)' }} />
            <span>{dict.nav.searchPlaceholderShort}</span>
          </button>

          {/* View Switch: Star Sea / My Atlas ONLY */}
          <div
            role="tablist"
            aria-label={dict.nav.viewSwitchAria}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 2,
              padding: '0 6px',
              borderLeft: '1px solid var(--line)',
              borderRight: '1px solid var(--line)',
              height: 24,
            }}
          >
            {[
              {
                id: 'sea',
                label: dict.nav.starSea,
                active: view === 'sea' || view === 'cards' || view === 'theater',
                onClick: onNavigateSea,
              },
              {
                id: 'atlas',
                label: dict.nav.myAtlas,
                active: view === 'atlas',
                onClick: goToAtlas,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={tab.active}
                onClick={() => {
                  soundEngine.playClick(3);
                  tab.onClick();
                }}
                style={{
                  height: 24,
                  padding: '0 10px',
                  fontSize: 12.5,
                  fontWeight: tab.active ? 500 : 400,
                  color: tab.active ? 'var(--text-1)' : 'var(--text-2)',
                  position: 'relative',
                  transition: 'color 180ms ease',
                }}
              >
                {tab.label}
                {tab.active && (
                  <span
                    style={{
                      position: 'absolute',
                      left: 10,
                      right: 10,
                      bottom: -10,
                      height: 1.5,
                      background: 'var(--accent)',
                    }}
                  />
                )}
              </button>
            ))}
          </div>

          {/* Global Bilingual Language Switcher + Utility Controls */}
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3, padding: '0 8px' }}>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick(4);
                toggleLocale();
              }}
              title={dict.nav.langToggleTitle}
              aria-label={dict.nav.langToggleAria}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                height: 26,
                padding: '0 9px',
                borderRadius: 'var(--radius-pill)',
                border: '1px solid var(--line-strong)',
                color: 'var(--text-1)',
                fontSize: 11.5,
                fontWeight: 500,
                marginRight: 4,
              }}
            >
              <Globe size={12.5} strokeWidth={1.7} style={{ color: 'var(--accent)' }} />
              <span>{locale === 'zh' ? '中文' : 'EN'}</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                soundEngine.playClick(4);
                toggleTheme({ x: e.clientX, y: e.clientY });
              }}
              title={theme === 'dark' ? dict.nav.themeToLight : dict.nav.themeToDark}
              aria-label={dict.nav.themeAria}
              style={iconBtnStyle(false)}
            >
              {theme === 'dark' ? <Sun size={14} strokeWidth={1.6} /> : <Moon size={14} strokeWidth={1.6} />}
            </button>

            <button
              type="button"
              onClick={toggleSound}
              title={soundEnabled ? dict.nav.soundOffTitle : dict.nav.soundOnTitle}
              aria-label={dict.nav.soundAria}
              style={iconBtnStyle(soundEnabled)}
            >
              {soundEnabled ? (
                <Volume2 size={14} strokeWidth={1.6} />
              ) : (
                <VolumeX size={14} strokeWidth={1.6} />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick(5);
                toggleFocusMode();
              }}
              title={focusMode ? dict.nav.focusExitTitle : dict.nav.focusEnterTitle}
              aria-label={dict.nav.focusAria}
              style={iconBtnStyle(focusMode)}
            >
              <Focus size={14} strokeWidth={1.6} />
            </button>
          </div>

          {/* Native Window Controls */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              height: '100%',
              borderLeft: '1px solid var(--line)',
            }}
          >
            <button
              type="button"
              onClick={() => void minimizeWindow()}
              aria-label={dict.nav.minimize}
              title={dict.nav.minimize}
              style={winBtnStyle(false)}
            >
              <Minus size={14} strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={() => void toggleMaximizeWindow().then(setMaximized)}
              aria-label={maximized ? dict.nav.restore : dict.nav.maximize}
              title={maximized ? dict.nav.restore : dict.nav.maximize}
              style={winBtnStyle(false)}
            >
              {maximized ? <Copy size={12} strokeWidth={1.5} /> : <Square size={12} strokeWidth={1.5} />}
            </button>
            <button
              type="button"
              onClick={() => void closeWindow()}
              onMouseEnter={() => setCloseHovered(true)}
              onMouseLeave={() => setCloseHovered(false)}
              aria-label={dict.nav.close}
              title={dict.nav.close}
              style={winBtnStyle(closeHovered)}
            >
              <X size={14} strokeWidth={1.6} />
            </button>
          </div>
        </div>
      </header>
    </>
  );
}

function iconBtnStyle(active: boolean): React.CSSProperties {
  return {
    width: 30,
    height: 30,
    borderRadius: 'var(--radius-panel)',
    display: 'grid',
    placeItems: 'center',
    color: active ? 'var(--accent)' : 'var(--text-2)',
    backgroundColor: active ? 'color-mix(in srgb, var(--accent) 10%, transparent)' : 'transparent',
    transition: 'color 180ms ease, background-color 180ms ease',
  };
}

function winBtnStyle(isDangerHover: boolean): React.CSSProperties {
  return {
    width: 44,
    height: '100%',
    display: 'grid',
    placeItems: 'center',
    color: isDangerHover ? '#FFFFFF' : 'var(--text-2)',
    backgroundColor: isDangerHover ? '#E5484D' : 'transparent',
    transition: 'background-color 150ms ease, color 150ms ease',
  };
}
