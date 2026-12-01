/**
 * Drag-and-drop and standard file picker for the Hexadecimal File Viewer.
 * Accepts arbitrary file extensions and unknown formats for read-only inspection.
 */

import React, { useId, useRef, useState } from "react";

interface HexFileUploadProps {
  onFileSelected: (file: File) => void;
  disabled?: boolean;
  hasFile?: boolean;
  onClear?: () => void;
}

export function HexFileUpload({
  onFileSelected,
  disabled = false,
  hasFile = false,
  onClear,
}: HexFileUploadProps) {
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
      className={`hex-upload-box ${isDragging ? "is-dragging" : ""} ${disabled ? "is-disabled" : ""}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      role="region"
      aria-label="Hex viewer file upload"
    >
      <input
        id={inputId}
        ref={inputRef}
        type="file"
        style={{ display: "none" }}
        disabled={disabled}
        onChange={handleChange}
        aria-label="Choose any file to inspect in hexadecimal"
      />

      <div className="hex-upload-icon-wrap" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="17 8 12 3 7 8" />
          <line x1="12" y1="3" x2="12" y2="15" />
        </svg>
      </div>

      <h2 className="hex-upload-title">
        {hasFile ? "Drop another file to replace hex view" : "Drop any file here to inspect raw hexadecimal bytes"}
      </h2>
      <p className="hex-upload-subtitle">
        Supports images, videos, audio, documents, archives, executables, and unknown extensions. Reads bounded slices locally.
      </p>

      <div className="hex-upload-actions">
        <button
          type="button"
          className="hex-btn-primary"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          {hasFile ? "Choose Another File" : "Choose File"}
        </button>
        {hasFile && onClear && (
          <button type="button" className="hex-btn-secondary" disabled={disabled} onClick={onClear}>
            Clear File
          </button>
        )}
      </div>

      <div className="hex-supported-chips" aria-label="Read-only inspection features">
        <span className="hex-format-chip">4 KB Visible Window</span>
        <span className="hex-format-chip">On-Demand File.slice()</span>
        <span className="hex-format-chip">HEX &amp; ASCII Search</span>
        <span className="hex-format-chip">Offset &amp; Byte Selection</span>
      </div>
    </div>
  );
}
