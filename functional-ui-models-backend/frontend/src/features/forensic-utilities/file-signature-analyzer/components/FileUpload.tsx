/**
 * Drag-and-drop and standard file input control for the File Signature Analyzer.
 * Accepts arbitrary file extensions so disguised or mismatched files can be inspected.
 */

import React, { useId, useRef, useState } from "react";

interface FileUploadProps {
  onFileSelected: (file: File) => void;
  disabled?: boolean;
  selectedFileName?: string | null;
  onReset?: () => void;
}

export function FileUpload({
  onFileSelected,
  disabled = false,
  selectedFileName = null,
  onReset,
}: FileUploadProps) {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!disabled) setIsDragging(true);
  };

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      onFileSelected(event.dataTransfer.files[0]);
    }
  };

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files.length > 0) {
      onFileSelected(event.target.files[0]);
      event.target.value = "";
    }
  };

  return (
    <div
      className={`sig-upload-box ${isDragging ? "is-dragging" : ""} ${disabled ? "is-disabled" : ""}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      role="region"
      aria-label="File signature upload area"
    >
      <input
        id={inputId}
        ref={inputRef}
        type="file"
        style={{ display: "none" }}
        disabled={disabled}
        onChange={handleChange}
        aria-label="Select any file to inspect its binary signature"
      />

      <div className="sig-upload-icon-wrap" aria-hidden="true">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="12" y1="18" x2="12" y2="12" />
          <line x1="9" y1="15" x2="15" y2="15" />
        </svg>
      </div>

      <h2 className="sig-upload-title">
        {selectedFileName ? "Drop another file to replace inspection" : "Drop any file here to inspect its binary signature"}
      </h2>
      <p className="sig-upload-subtitle">
        Accepts any extension. Inspects only bounded header/tail bytes locally in your browser without uploading the file.
      </p>

      <div className="sig-upload-actions">
        <button
          type="button"
          className="sig-btn-primary"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          {selectedFileName ? "Select Another File" : "Choose File"}
        </button>
        {selectedFileName && onReset && (
          <button
            type="button"
            className="sig-btn-secondary"
            disabled={disabled}
            onClick={onReset}
          >
            Clear Inspection
          </button>
        )}
      </div>

      <div className="sig-format-chips" aria-label="Example supported signatures">
        <span className="sig-format-chip">Images (PNG, JPEG, WebP, AVIF, TIFF)</span>
        <span className="sig-format-chip">Documents &amp; Containers (PDF, ZIP, OLE2, TAR)</span>
        <span className="sig-format-chip">Audio &amp; Video (MP4, MOV, MKV, WAV, FLAC, MP3)</span>
        <span className="sig-format-chip">Binaries (PE, ELF)</span>
      </div>
    </div>
  );
}
