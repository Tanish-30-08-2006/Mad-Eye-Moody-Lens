import { useId, useRef, useState } from "react";
import type { ChangeEvent, DragEvent, ReactNode, RefObject } from "react";
import { UploadIcon } from "../Icons";

interface DropzoneProps {
  prompt: string;
  hint?: string;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  inputId?: string;
  inputRef?: RefObject<HTMLInputElement>;
  ariaLabel?: string;
  progress?: number | null;
  onFilesSelected: (files: FileList) => void;
  children?: ReactNode;
  className?: string;
}

/** Shared soft-card file dropzone with 1px hairline border and thin 2px progress track. */
export function Dropzone({
  prompt,
  hint,
  accept,
  multiple = false,
  disabled = false,
  inputId,
  inputRef,
  ariaLabel,
  progress = null,
  onFilesSelected,
  children,
  className = "",
}: DropzoneProps) {
  const generatedId = useId();
  const resolvedId = inputId ?? generatedId;
  const fallbackRef = useRef<HTMLInputElement>(null);
  const resolvedRef = inputRef ?? fallbackRef;
  const [dragging, setDragging] = useState(false);

  const handleDragOver = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    if (!disabled) setDragging(true);
  };

  const handleDragLeave = () => {
    setDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(e.dataTransfer.files);
    }
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onFilesSelected(e.target.files);
    }
  };

  const cls = [
    "mml-dropzone",
    dragging ? "is-dragging" : "",
    disabled ? "is-disabled" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={cls}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={(e) => {
        if (disabled) return;
        const target = e.target as HTMLElement;
        if (target.closest("button, a, input, select, textarea, label")) return;
        resolvedRef.current?.click();
      }}
    >
      <input
        ref={resolvedRef}
        id={resolvedId}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        aria-label={ariaLabel ?? prompt}
        className="mml-dropzone__input"
        onChange={handleChange}
      />
      <div className="mml-dropzone__head">
        <UploadIcon width={22} height={22} />
      </div>
      <p className="mml-dropzone__prompt">{prompt}</p>
      {hint && <p className="mml-dropzone__hint">{hint}</p>}
      {children}
      {typeof progress === "number" && (
        <div
          className="mml-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(Math.max(0, Math.min(1, progress)) * 100)}
        >
          <div
            className="mml-progress__bar"
            style={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%` }}
          />
        </div>
      )}
    </div>
  );
}
