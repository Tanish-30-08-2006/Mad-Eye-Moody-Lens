import { useEffect, useRef, useState } from "react";
import { useScrolled } from "../hooks/useReveal";
import type { BackendState } from "../hooks/useModels";

export const STATE_TEXT: Record<BackendState, string> = {
  connecting: "Connecting",
  warming: "Loading models",
  online: "Detectors online",
  offline: "Backend offline",
};

export function StatusDot({ state }: { state: BackendState }) {
  const cls =
    state === "online" ? "dot--online" : state === "warming" ? "dot--warming" : state === "offline" ? "dot--offline" : "";
  return <span className={`dot ${cls} ${state === "offline" ? "" : "dot--pulse"}`} aria-hidden="true" />;
}

const LINKS = [
  ["Analyse", "#analyse"],
  ["What it checks", "#checks"],
  ["Models", "#models"],
  ["History", "#history"],
  ["Limitations", "#limitations"],
] as const;

const UTILITIES = [
  ["Duplicate image detector", "#duplicate-detection"],
  ["SHA-256 generator", "#sha256-generator"],
  ["Metadata and EXIF viewer", "#exif-viewer"],
] as const;

export function Nav({ state }: { state: BackendState }) {
  const scrolled = useScrolled();
  const [utilitiesOpen, setUtilitiesOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const header = useRef<HTMLElement | null>(null);
  const closeAll = () => {
    setUtilitiesOpen(false);
    setMenuOpen(false);
  };

  // Menus open on click and stay open until a choice, Escape or a click elsewhere: a hover menu
  // closed while the pointer was still crossing the gap below its button.
  useEffect(() => {
    if (!utilitiesOpen && !menuOpen) return;
    const away = (e: Event) => {
      if (!header.current?.contains(e.target as Node)) closeAll();
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && closeAll();
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [utilitiesOpen, menuOpen]);

  return (
    <header ref={header} className={`nav ${scrolled ? "is-scrolled" : ""} ${menuOpen ? "is-open" : ""}`}>
      <div className="container nav__inner">
        <a className="brand" href="#top" aria-label="Mad-Eye Moody Lens, back to top">
          <svg className="brand__mark" viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="16" cy="16" r="14" />
            <circle className="brand__iris" cx="16" cy="16" r="6.5" />
          </svg>
          <span>Moody Lens</span>
        </a>
        <nav id="primary-nav" aria-label="Primary">
          <ul className="nav__links">
            {LINKS.map(([label, href]) => (
              <li key={href}>
                <a href={href} onClick={closeAll}>
                  {label}
                </a>
              </li>
            ))}
            <li className="nav__dropdown">
              <button
                type="button"
                className="nav__dropdown-btn"
                onClick={() => setUtilitiesOpen((v) => !v)}
                aria-expanded={utilitiesOpen}
                aria-controls="nav-tools"
              >
                Forensic tools
                <svg className="nav__caret" viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M2.5 4.5L6 8l3.5-3.5" />
                </svg>
              </button>
              <ul id="nav-tools" className="nav__dropdown-menu" hidden={!utilitiesOpen}>
                {UTILITIES.map(([label, href]) => (
                  <li className="nav__dropdown-item" key={href}>
                    <a href={href} onClick={closeAll}>
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </li>
          </ul>
        </nav>
        <div className="nav__end">
          <div className="nav__status" role="status" aria-live="polite" title={STATE_TEXT[state]}>
            <StatusDot state={state} />
            <span className="sr-only">{STATE_TEXT[state]}</span>
          </div>
          <a className="btn nav__cta" href="#analyse" onClick={closeAll}>
            <span>Analyse a file</span>
          </a>
          <button
            type="button"
            className="nav__menu"
            aria-expanded={menuOpen}
            aria-controls="primary-nav"
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span className="sr-only">{menuOpen ? "Close menu" : "Open menu"}</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={menuOpen ? "M5 5l14 14M19 5L5 19" : "M3 6h18M3 12h18M3 18h18"} />
            </svg>
          </button>
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="container footer__inner">
        <div>
          <p className="footer__brand">Mad-Eye Moody Lens</p>
          <p>DA-IICT, IT314 Software Engineering</p>
        </div>
        <p>Verdicts are estimates, not forensic proof.</p>
      </div>
    </footer>
  );
}
