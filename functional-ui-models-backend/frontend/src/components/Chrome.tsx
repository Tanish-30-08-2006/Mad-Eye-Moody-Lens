import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { useScrolled } from "../hooks/useReveal";
import type { BackendState } from "../hooks/useModels";
import type { UserProfile } from "../api/auth";
import type { AppView } from "../utils/app-navigation";
import {
  ChevronDownIcon,
  CloseIcon,
  LandmarkIcon,
  PenSearchIcon,
  ShieldIcon,
  UserIcon,
} from "./Icons";

export const STATE_TEXT: Record<BackendState, string> = {
  connecting: "Connecting",
  warming: "Loading models",
  online: "Detectors online",
  offline: "Backend offline",
};

export function StatusDot({ state }: { state: BackendState }) {
  const cls =
    state === "online"
      ? "dot--online"
      : state === "warming"
        ? "dot--warming"
        : state === "offline"
          ? "dot--offline"
          : "";
  return <span className={`dot ${cls}`} aria-hidden="true" />;
}

const TOOL_LINKS: ReadonlyArray<{ view: Exclude<AppView, "main">; href: string; label: string }> = [
  { view: "duplicate", href: "#duplicate-detection", label: "Duplicate Image Detector" },
  { view: "sha256", href: "#sha256-generator", label: "SHA-256 Generator & Comparator" },
  { view: "exif", href: "#exif-viewer", label: "Image Metadata & EXIF Viewer" },
  { view: "signature", href: "#file-signature-analyzer", label: "File Signature Analyzer" },
  { view: "hex", href: "#hex-viewer", label: "Hex Viewer" },
];

const ROLE_META: Record<string, { label: string }> = {
  public: { label: "Sign in" },
  journalist: { label: "Journalist" },
  enterprise_admin: { label: "Social media platform" },
  govt_officer: { label: "Government official" },
};

export function Nav({
  state,
  user,
  currentView,
  onOpenStakeholderModal,
  onNavigate,
  onLogout,
}: {
  state: BackendState;
  user?: UserProfile;
  currentView?: AppView;
  onOpenStakeholderModal?: () => void;
  onNavigate?: (view: AppView) => void;
  onLogout?: () => void;
}) {
  const scrolled = useScrolled();
  const [toolsOpen, setToolsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const dropdownRef = useRef<HTMLLIElement>(null);
  const toolsBtnRef = useRef<HTMLButtonElement>(null);
  const menuItemRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const accountRef = useRef<HTMLDivElement>(null);
  const accountBtnRef = useRef<HTMLButtonElement>(null);
  const mobileToggleRef = useRef<HTMLButtonElement>(null);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);

  const isGuest = !user || user.role === "public" || user.is_anonymous;
  const roleLabel = isGuest ? "Sign in" : (ROLE_META[user.role]?.label ?? "Workspace");

  useEffect(() => {
    const closeTransientMenus = () => {
      setToolsOpen(false);
      setAccountOpen(false);
      setMobileOpen(false);
    };

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (dropdownRef.current && !dropdownRef.current.contains(target)) {
        setToolsOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(target)) {
        setAccountOpen(false);
      }
    };

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as Node;
      if (dropdownRef.current && !dropdownRef.current.contains(target)) {
        setToolsOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(target)) {
        setAccountOpen(false);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (toolsOpen) {
        setToolsOpen(false);
        toolsBtnRef.current?.focus();
      }
      if (accountOpen) {
        setAccountOpen(false);
        accountBtnRef.current?.focus();
      }
      if (mobileOpen) {
        setMobileOpen(false);
        mobileToggleRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("popstate", closeTransientMenus);
    window.addEventListener("hashchange", closeTransientMenus);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("popstate", closeTransientMenus);
      window.removeEventListener("hashchange", closeTransientMenus);
    };
  }, [toolsOpen, accountOpen, mobileOpen]);

  useEffect(() => {
    setToolsOpen(false);
    setAccountOpen(false);
    setMobileOpen(false);
  }, [currentView]);

  useEffect(() => {
    if (mobileOpen) {
      requestAnimationFrame(() => mobileCloseRef.current?.focus());
    }
  }, [mobileOpen]);

  const navigateOrAnchor = (hash: string) => {
    setMobileOpen(false);
    setToolsOpen(false);
    setAccountOpen(false);
    onNavigate?.("main");
    if (typeof window !== "undefined") {
      requestAnimationFrame(() => {
        const el = document.querySelector(hash);
        if (el) el.scrollIntoView({ behavior: "smooth" });
      });
    }
  };

  const handleToolsKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setAccountOpen(false);
      setToolsOpen(true);
      requestAnimationFrame(() => menuItemRefs.current[0]?.focus());
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setAccountOpen(false);
      setToolsOpen(true);
      requestAnimationFrame(() => menuItemRefs.current[TOOL_LINKS.length - 1]?.focus());
    }
  };

  const handleMenuItemKeyDown = (event: ReactKeyboardEvent<HTMLAnchorElement>, index: number) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      menuItemRefs.current[(index + 1) % TOOL_LINKS.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (index === 0) {
        setToolsOpen(false);
        toolsBtnRef.current?.focus();
      } else {
        menuItemRefs.current[index - 1]?.focus();
      }
    } else if (event.key === "Home") {
      event.preventDefault();
      menuItemRefs.current[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      menuItemRefs.current[TOOL_LINKS.length - 1]?.focus();
    }
  };

  const renderRoleIcon = () => {
    if (!user || isGuest) return <UserIcon width={16} height={16} />;
    if (user.role === "govt_officer") return <LandmarkIcon width={16} height={16} />;
    if (user.role === "enterprise_admin") return <ShieldIcon width={16} height={16} />;
    return <PenSearchIcon width={16} height={16} />;
  };

  return (
    <>
      <header className={`site-header ${scrolled ? "is-scrolled" : ""}`}>
        <div className="container site-header__inner">
          <a
            className="brand"
            href="#top"
            onClick={(e) => {
              if (onNavigate) {
                e.preventDefault();
                navigateOrAnchor("#top");
              }
            }}
            aria-label="Mad-Eye Moody Lens, home"
          >
            <img className="brand__mark" src="/favicon.svg?v=2" alt="" width={24} height={24} aria-hidden="true" />
            <span>Mad-Eye Moody Lens</span>
          </a>

          <nav className="site-nav" aria-label="Primary">
            <ul className="site-nav__list">
              <li>
                <a
                  className="site-nav__link"
                  href="#analyse"
                  onClick={(e) => {
                    if (onNavigate) {
                      e.preventDefault();
                      navigateOrAnchor("#analyse");
                    }
                  }}
                >
                  Analyse
                </a>
              </li>

              <li ref={dropdownRef} className="site-nav__dropdown">
                <button
                  ref={toolsBtnRef}
                  type="button"
                  className="site-nav__trigger"
                  onClick={() => {
                    setAccountOpen(false);
                    setToolsOpen((v) => !v);
                  }}
                  onKeyDown={handleToolsKeyDown}
                  aria-expanded={toolsOpen}
                  aria-haspopup="menu"
                  aria-controls="tools-dropdown-menu"
                >
                  <span>Tools</span>
                  <ChevronDownIcon width={15} height={15} />
                </button>
                {toolsOpen && (
                  <ul id="tools-dropdown-menu" className="site-nav__menu" role="menu">
                    {TOOL_LINKS.map((item, idx) => {
                      const active = currentView === item.view;
                      return (
                        <li key={item.view} role="none">
                          <a
                            ref={(el) => (menuItemRefs.current[idx] = el)}
                            role="menuitem"
                            href={item.href}
                            className={`site-nav__menu-item ${active ? "is-active" : ""}`.trim()}
                            aria-current={active ? "page" : undefined}
                            onKeyDown={(e) => handleMenuItemKeyDown(e, idx)}
                            onClick={(e) => {
                              setToolsOpen(false);
                              if (onNavigate && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                                e.preventDefault();
                                onNavigate(item.view);
                              }
                            }}
                          >
                            {item.label}
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>

              <li>
                <a
                  className="site-nav__link"
                  href="#models"
                  onClick={(e) => {
                    if (onNavigate) {
                      e.preventDefault();
                      navigateOrAnchor("#models");
                    }
                  }}
                >
                  Models
                </a>
              </li>

              <li>
                <a
                  className="site-nav__link"
                  href="#how"
                  onClick={(e) => {
                    if (onNavigate) {
                      e.preventDefault();
                      navigateOrAnchor("#how");
                    }
                  }}
                >
                  How it works
                </a>
              </li>

              <li>
                <a
                  className="site-nav__link"
                  href="#history"
                  onClick={(e) => {
                    if (onNavigate) {
                      e.preventDefault();
                      navigateOrAnchor("#history");
                    }
                  }}
                >
                  History
                </a>
              </li>

              <li>
                <a
                  className="site-nav__link"
                  href="#limitations"
                  onClick={(e) => {
                    if (onNavigate) {
                      e.preventDefault();
                      navigateOrAnchor("#limitations");
                    }
                  }}
                >
                  About
                </a>
              </li>
            </ul>
          </nav>

          <div className="site-header__right">
            <div
              className={`nav-status ${state === "offline" ? "nav-status--offline" : ""}`}
              role="status"
              aria-live="polite"
            >
              <StatusDot state={state} />
              <span>{STATE_TEXT[state]}</span>
            </div>

            {onOpenStakeholderModal && (
              <div ref={accountRef} className="account-menu">
                <button
                  ref={accountBtnRef}
                  type="button"
                  className="mml-btn mml-btn--primary mml-btn--sm"
                  aria-expanded={!isGuest ? accountOpen : undefined}
                  aria-haspopup={!isGuest ? "menu" : "dialog"}
                  onClick={() => {
                    setToolsOpen(false);
                    if (isGuest) {
                      onOpenStakeholderModal();
                    } else {
                      setAccountOpen((v) => !v);
                    }
                  }}
                  title={isGuest ? "Sign in" : `Signed in: ${user?.email}`}
                >
                  {renderRoleIcon()}
                  <span>{roleLabel}</span>
                </button>

                {!isGuest && accountOpen && (
                  <div className="account-menu__panel" role="menu">
                    <div className="account-menu__meta">{user?.email}</div>
                    <button
                      type="button"
                      role="menuitem"
                      className="account-menu__btn"
                      onClick={() => {
                        setAccountOpen(false);
                        onOpenStakeholderModal();
                      }}
                    >
                      Switch role
                    </button>
                    {onLogout && (
                      <button
                        type="button"
                        role="menuitem"
                        className="account-menu__btn"
                        onClick={() => {
                          setAccountOpen(false);
                          onLogout();
                        }}
                      >
                        Sign out
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            <button
              ref={mobileToggleRef}
              type="button"
              className="mobile-nav-toggle"
              aria-label="Open menu"
              aria-expanded={mobileOpen}
              onClick={() => {
                setToolsOpen(false);
                setAccountOpen(false);
                setMobileOpen(true);
              }}
            >
              <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {mobileOpen && (
        <div className="mobile-menu" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div className="mobile-menu__head">
            <span className="brand">Mad-Eye Moody Lens</span>
            <button
              ref={mobileCloseRef}
              type="button"
              className="modal-card__close"
              aria-label="Close menu"
              onClick={() => {
                setMobileOpen(false);
                mobileToggleRef.current?.focus();
              }}
            >
              <CloseIcon width={18} height={18} />
            </button>
          </div>

          <div className="mobile-menu__links">
            <a
              href="#analyse"
              className="mobile-menu__link"
              onClick={(e) => {
                e.preventDefault();
                navigateOrAnchor("#analyse");
              }}
            >
              Analyse
            </a>

            <div>
              <span className="mml-eyebrow" style={{ marginBottom: 8 }}>
                Tools
              </span>
              <div className="mobile-menu__sublinks">
                {TOOL_LINKS.map((item) => (
                  <a
                    key={item.view}
                    href={item.href}
                    className="mobile-menu__sublink"
                    onClick={(e) => {
                      setMobileOpen(false);
                      if (onNavigate) {
                        e.preventDefault();
                        onNavigate(item.view);
                      }
                    }}
                  >
                    {item.label}
                  </a>
                ))}
              </div>
            </div>

            <a
              href="#models"
              className="mobile-menu__link"
              onClick={(e) => {
                e.preventDefault();
                navigateOrAnchor("#models");
              }}
            >
              Models
            </a>

            <a
              href="#how"
              className="mobile-menu__link"
              onClick={(e) => {
                e.preventDefault();
                navigateOrAnchor("#how");
              }}
            >
              How it works
            </a>

            <a
              href="#history"
              className="mobile-menu__link"
              onClick={(e) => {
                e.preventDefault();
                navigateOrAnchor("#history");
              }}
            >
              History
            </a>

            <a
              href="#limitations"
              className="mobile-menu__link"
              onClick={(e) => {
                e.preventDefault();
                navigateOrAnchor("#limitations");
              }}
            >
              About
            </a>
          </div>

          <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 14 }}>
            <div className={`nav-status ${state === "offline" ? "nav-status--offline" : ""}`}>
              <StatusDot state={state} />
              <span>{STATE_TEXT[state]}</span>
            </div>
            {onOpenStakeholderModal && (
              <button
                type="button"
                className="mml-btn mml-btn--primary"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenStakeholderModal();
                }}
              >
                {roleLabel}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export function Footer({ onNavigate }: { onNavigate?: (view: AppView) => void }) {
  const goMainSection = (hash: string) => {
    onNavigate?.("main");
    if (typeof window !== "undefined") {
      requestAnimationFrame(() => {
        document.querySelector(hash)?.scrollIntoView({ behavior: "smooth" });
      });
    }
  };

  return (
    <footer className="site-footer">
      <div className="container site-footer__inner">
        <div className="site-footer__top">
          <a
            href="#top"
            className="site-footer__brand"
            onClick={(e) => {
              if (onNavigate) {
                e.preventDefault();
                goMainSection("#top");
              }
            }}
          >
            Mad-Eye Moody Lens
          </a>

          <nav className="site-footer__links" aria-label="Footer">
            <a
              href="#analyse"
              className="site-footer__link"
              onClick={(e) => {
                if (onNavigate) {
                  e.preventDefault();
                  goMainSection("#analyse");
                }
              }}
            >
              Analyse
            </a>
            <a
              href="#tools"
              className="site-footer__link"
              onClick={(e) => {
                if (onNavigate) {
                  e.preventDefault();
                  goMainSection("#tools");
                }
              }}
            >
              Tools
            </a>
            <a
              href="#models"
              className="site-footer__link"
              onClick={(e) => {
                if (onNavigate) {
                  e.preventDefault();
                  goMainSection("#models");
                }
              }}
            >
              Models
            </a>
            <a
              href="#how"
              className="site-footer__link"
              onClick={(e) => {
                if (onNavigate) {
                  e.preventDefault();
                  goMainSection("#how");
                }
              }}
            >
              How it works
            </a>
            <a
              href="#history"
              className="site-footer__link"
              onClick={(e) => {
                if (onNavigate) {
                  e.preventDefault();
                  goMainSection("#history");
                }
              }}
            >
              History
            </a>
            <a
              href="#faq"
              className="site-footer__link"
              onClick={(e) => {
                if (onNavigate) {
                  e.preventDefault();
                  goMainSection("#faq");
                }
              }}
            >
              About
            </a>
            <a
              href="#limitations"
              className="site-footer__link"
              onClick={(e) => {
                if (onNavigate) {
                  e.preventDefault();
                  goMainSection("#limitations");
                }
              }}
            >
              Limitations
            </a>
          </nav>
        </div>

        <div className="site-footer__bottom">
          <span>Built as coursework at DA-IICT. Not a certified forensic tool.</span>
          <span>Pretrained image and face weights are non-commercial (CC BY-NC 3.0 / research use).</span>
          <span>© 2026 Mad-Eye Moody Lens.</span>
        </div>
      </div>
    </footer>
  );
}
