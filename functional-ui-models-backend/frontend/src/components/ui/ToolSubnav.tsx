import { ArrowLeftIcon } from "../Icons";
import { type AppView, buildUrlForView } from "../../utils/app-navigation";

interface ToolSubnavProps {
  current: AppView;
  onNavigate?: (view: AppView) => void;
}

const SUBNAV_ITEMS: ReadonlyArray<{ view: AppView; href: string; label: string }> = [
  { view: "main", href: "#analyse", label: "Analyser" },
  { view: "duplicate", href: "#duplicate-detection", label: "Duplicate Image Detector" },
  { view: "sha256", href: "#sha256-generator", label: "SHA-256" },
  { view: "exif", href: "#exif-viewer", label: "EXIF" },
  { view: "signature", href: "#file-signature-analyzer", label: "File Signature" },
  { view: "hex", href: "#hex-viewer", label: "Hex Viewer" },
];

/** Shared secondary navigation bar across all forensic utility pages. */
export function ToolSubnav({ current, onNavigate }: ToolSubnavProps) {
  return (
    <nav className="mml-subnav" aria-label="Forensic utilities">
      {SUBNAV_ITEMS.map((item) => {
        const isCurrent = item.view === current;
        return (
          <a
            key={item.view}
            href={item.href}
            className="mml-subnav__link"
            aria-current={isCurrent ? "page" : undefined}
            onClick={(e) => {
              e.preventDefault();
              if (onNavigate) {
                onNavigate(item.view);
              } else if (typeof window !== "undefined") {
                window.history.pushState(
                  { view: item.view },
                  "",
                  buildUrlForView(item.view, window.location)
                );
                window.dispatchEvent(new PopStateEvent("popstate"));
              }
            }}
          >
            {item.view === "main" && <ArrowLeftIcon width={16} height={16} />}
            <span>{item.label}</span>
          </a>
        );
      })}
    </nav>
  );
}
