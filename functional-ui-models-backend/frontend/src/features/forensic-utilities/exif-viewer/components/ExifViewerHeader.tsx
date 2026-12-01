/**
 * Header component for Image Metadata & EXIF Viewer.
 */

import { LockIcon } from "../../../../components/Icons";

interface ExifViewerHeaderProps {
  onNavigateHome?: () => void;
  onNavigateDuplicate?: () => void;
  onNavigateSha256?: () => void;
}

export function ExifViewerHeader(_props: ExifViewerHeaderProps) {
  return (
    <header className="utility-header">
      <p className="mml-eyebrow">Forensic Utilities · Metadata Inspection</p>
      <h1 className="mml-heading-utility">Image Metadata &amp; EXIF Viewer.</h1>
      <p className="mml-lede">
        Inspect camera tags, timestamps, editing software, and GPS coordinates locally.
      </p>

      <div className="utility-privacy" role="note">
        <LockIcon width={16} height={16} />
        <span>
          <strong>Runs entirely in your browser.</strong> <strong>Your files never leave this device.</strong>
        </span>
      </div>
    </header>
  );
}
