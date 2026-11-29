/** The bar above a forensic tool: back to the analyser, and across to the other tools. */
const TOOLS = [
  { view: "duplicate", href: "#duplicate-detection", label: "Duplicate image detector" },
  { view: "sha256", href: "#sha256-generator", label: "SHA-256 generator" },
  { view: "exif", href: "#exif-viewer", label: "Metadata and EXIF viewer" },
] as const;

export type ToolView = (typeof TOOLS)[number]["view"];

export function ToolNav({ current, onView }: { current: ToolView; onView: (view: ToolView | "main") => void }) {
  return (
    <nav className="toolnav container" aria-label="Forensic tools">
      <a href="#analyse" onClick={() => onView("main")}>
        Back to the analyser
      </a>
      {TOOLS.map((t) => (
        <a key={t.view} href={t.href} onClick={() => onView(t.view)} aria-current={t.view === current ? "page" : undefined}>
          {t.label}
        </a>
      ))}
    </nav>
  );
}
