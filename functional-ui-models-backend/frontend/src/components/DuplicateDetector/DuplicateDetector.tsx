import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ApiError,
  compareDuplicates,
  DuplicateCompareResponse,
} from "../../api/client";
import type { BackendState } from "../../hooks/useModels";
import { CloseIcon, DownloadIcon, DuplicateIcon, ShieldAlertIcon } from "../Icons";
import { Disclosure, Dropzone, Tag, VerdictBadge } from "../ui";
import {
  downloadForensicReport,
  ImageDimension,
} from "./reportGenerator";
import "./DuplicateDetector.css";

interface SelectedImage {
  id: string;
  file: File;
  previewUrl: string;
  error?: string;
}

const MAX_FILES = 20;
const MIN_FILES = 2;
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const MAX_TOTAL_SIZE = 200 * 1024 * 1024; // 200 MB
const ALLOWED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];
const ALLOWED_MIME_PREFIXES = ["image/jpeg", "image/png", "image/webp"];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFormat(file: File): string {
  const ext = file.name.split(".").pop()?.toUpperCase();
  if (ext) return ext;
  if (file.type) return file.type.replace("image/", "").toUpperCase();
  return "IMG";
}

export function DuplicateDetector({ backendState }: { backendState?: BackendState }) {
  const [selectedImages, setSelectedImages] = useState<SelectedImage[]>([]);
  const [isComparing, setIsComparing] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DuplicateCompareResponse | null>(null);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [dimensionsMap, setDimensionsMap] = useState<Map<string, ImageDimension>>(new Map());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  const previewMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const img of selectedImages) {
      map.set(img.file.name, img.previewUrl);
    }
    return map;
  }, [selectedImages]);

  useEffect(() => {
    return () => {
      selectedImages.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    };
  }, [selectedImages]);

  const validateSingleFile = (file: File): string | undefined => {
    const ext = "." + (file.name.split(".").pop()?.toLowerCase() || "");
    const hasValidExt = ALLOWED_EXTENSIONS.includes(ext);
    const hasValidMime = ALLOWED_MIME_PREFIXES.includes(file.type.toLowerCase());
    if (!hasValidExt && !hasValidMime) {
      return "Unsupported format (JPG, PNG, WEBP only)";
    }
    if (file.size === 0) {
      return "Empty file (0 bytes)";
    }
    if (file.size > MAX_FILE_SIZE) {
      return "Exceeds 10 MB limit";
    }
    return undefined;
  };

  const handleFiles = (fileList: FileList | File[]) => {
    setError(null);
    setResult(null);
    setReportError(null);
    const filesArray = Array.from(fileList);
    if (filesArray.length === 0) return;

    const currentCount = selectedImages.length;
    if (currentCount + filesArray.length > MAX_FILES) {
      setError(
        `Maximum ${MAX_FILES} images allowed per batch. You selected ${currentCount + filesArray.length}.`
      );
      return;
    }

    const currentTotalSize = selectedImages.reduce((acc, item) => acc + item.file.size, 0);
    const addedSize = filesArray.reduce((acc, f) => acc + f.size, 0);
    if (currentTotalSize + addedSize > MAX_TOTAL_SIZE) {
      setError(`Total batch size exceeds 200 MB limit.`);
      return;
    }

    const existingKeys = new Set(selectedImages.map((s) => `${s.file.name}-${s.file.size}`));
    const newEntries: SelectedImage[] = [];

    for (const f of filesArray) {
      const key = `${f.name}-${f.size}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);

      const fileErr = validateSingleFile(f);
      const previewUrl = URL.createObjectURL(f);

      if (!fileErr) {
        const probeImg = new Image();
        probeImg.onload = () => {
          setDimensionsMap((prev) => {
            const next = new Map(prev);
            next.set(f.name, { width: probeImg.naturalWidth, height: probeImg.naturalHeight });
            return next;
          });
        };
        probeImg.src = previewUrl;
      }

      newEntries.push({
        id: `${f.name}-${f.size}-${Math.random().toString(36).slice(2)}`,
        file: f,
        previewUrl,
        error: fileErr,
      });
    }

    if (newEntries.length > 0) {
      setSelectedImages((prev) => [...prev, ...newEntries]);
    }
  };

  const removeImage = (id: string) => {
    setSelectedImages((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((i) => i.id !== id);
    });
    setResult(null);
    setError(null);
    setReportError(null);
  };

  const clearAll = () => {
    selectedImages.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    setSelectedImages([]);
    setResult(null);
    setError(null);
    setProgress(null);
    setReportError(null);
    setIsGeneratingReport(false);
    setDimensionsMap(new Map());
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleDownloadReport = async () => {
    if (!result || isGeneratingReport) return;
    setIsGeneratingReport(true);
    setReportError(null);

    try {
      await downloadForensicReport({
        result,
        selectedImages,
        dimensionsMap,
      });
    } catch (err) {
      setReportError(err instanceof Error ? err.message : "Failed to generate forensic PDF report.");
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const startComparison = async () => {
    const valid = selectedImages.filter((img) => !img.error);
    if (valid.length < MIN_FILES) {
      setError(`Please select at least ${MIN_FILES} valid images to compare.`);
      return;
    }

    setIsComparing(true);
    setProgress(0);
    setError(null);

    try {
      const res = await compareDuplicates(
        valid.map((img) => img.file),
        (fraction) => setProgress(fraction)
      );
      setResult(res);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("An unexpected error occurred during comparison.");
      }
    } finally {
      setIsComparing(false);
      setProgress(null);
    }
  };

  const validImageCount = selectedImages.filter((i) => !i.error).length;
  const totalBytes = selectedImages.reduce((acc, i) => acc + i.file.size, 0);

  return (
    <div id="duplicate-detection" className="dup-page">
      <header className="utility-header">
        <p className="mml-eyebrow">Forensic Utility · Pairwise Similarity</p>
        <h1 className="mml-heading-utility">Duplicate Image Detector.</h1>
        <p className="mml-lede">
          Compare 2 to 20 images using cryptographic SHA-256 byte hashes and 64-bit perceptual hashing.
        </p>
        <div className="utility-privacy">
          <ShieldAlertIcon width={16} height={16} />
          <span>
            <strong>Processed via backend memory:</strong> selected images are compared on the API and{" "}
            <strong>cleared once the request finishes.</strong>
          </span>
        </div>

        {backendState === "offline" && (
          <div className="mml-alert mml-alert--warning" role="status">
            <strong>Backend offline.</strong> Start the FastAPI server on{" "}
            <span className="mono">http://localhost:8000</span> to run image hashing and comparison.
          </div>
        )}
      </header>

      <Dropzone
        inputId={inputId}
        inputRef={fileInputRef}
        multiple
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        disabled={isComparing}
        progress={progress}
        prompt="Drop images here, or choose files from your device."
        hint="JPG, PNG, WEBP · 2 to 20 images · up to 10 MB per file · up to 200 MB total"
        onFilesSelected={handleFiles}
      >
        <div className="mml-dropzone__actions">
          <button
            type="button"
            className="mml-btn mml-btn--primary mml-btn--sm"
            disabled={isComparing}
            onClick={() => fileInputRef.current?.click()}
          >
            <DuplicateIcon width={16} height={16} />
            <span>Browse files</span>
          </button>
        </div>
      </Dropzone>

      {selectedImages.length > 0 && (
        <section className="dup-section" aria-label="Selected images">
          <div className="dup-toolbar">
            <div>
              <strong>
                Selected images ({selectedImages.length}/{MAX_FILES})
              </strong>{" "}
              <span className="mono" style={{ color: "var(--ink-soft)", fontSize: 13 }}>
                {formatBytes(totalBytes)}
              </span>
              {validImageCount < selectedImages.length && (
                <span style={{ color: "var(--fake)", marginLeft: 10, fontSize: 13 }}>
                  {selectedImages.length - validImageCount} invalid
                </span>
              )}
            </div>
            <button
              type="button"
              className="mml-btn mml-btn--ghost mml-btn--sm"
              onClick={clearAll}
              disabled={isComparing}
            >
              Clear all
            </button>
          </div>

          <div className="dup-files-grid">
            {selectedImages.map((img) => (
              <div key={img.id} className={`dup-file-card ${img.error ? "has-error" : ""}`}>
                <div className="dup-thumb-wrap">
                  <img src={img.previewUrl} alt={img.file.name} className="dup-thumb" />
                </div>
                <div className="dup-file-info">
                  <div className="dup-file-name" title={img.file.name}>
                    {img.file.name}
                  </div>
                  <div className="dup-file-meta">
                    <Tag>{getFormat(img.file)}</Tag>
                    <span className="mono">{formatBytes(img.file.size)}</span>
                  </div>
                  {img.error && <div className="dup-file-error">{img.error}</div>}
                </div>
                <button
                  type="button"
                  className="dup-remove-btn"
                  onClick={() => removeImage(img.id)}
                  disabled={isComparing}
                  aria-label={`Remove ${img.file.name}`}
                >
                  <CloseIcon width={14} height={14} />
                </button>
              </div>
            ))}
          </div>

          <div className="dup-actions">
            <button
              type="button"
              className="mml-btn mml-btn--primary"
              onClick={startComparison}
              disabled={validImageCount < MIN_FILES || isComparing}
            >
              {isComparing
                ? progress !== null && progress > 0
                  ? `Uploading (${Math.round(progress * 100)}%)`
                  : "Comparing images..."
                : `Compare ${validImageCount} images`}
            </button>
            {validImageCount < MIN_FILES && (
              <span className="note">Select at least {MIN_FILES} valid images to start comparison.</span>
            )}
          </div>
        </section>
      )}

      {error && (
        <div className="mml-alert mml-alert--error dup-banner" role="alert">
          <div>
            <strong>Error:</strong> {error}
          </div>
          <button
            type="button"
            className="mml-btn mml-btn--secondary mml-btn--sm"
            onClick={startComparison}
          >
            Retry
          </button>
        </div>
      )}

      {result && (
        <section className="dup-results" aria-label="Comparison results">
          <div className="dup-results__head">
            <div>
              <h2 className="mml-heading-section" style={{ fontSize: "clamp(1.5rem, 2.8vw, 2.25rem)" }}>
                Comparison summary.
              </h2>
              <p className="note">Derived from {result.summary.total_images} uploaded files.</p>
            </div>
            <div className="dup-results__actions">
              <button
                type="button"
                id="download-forensic-report-btn"
                className="mml-btn mml-btn--primary mml-btn--sm"
                onClick={handleDownloadReport}
                disabled={isGeneratingReport}
              >
                <DownloadIcon width={16} height={16} />
                <span>{isGeneratingReport ? "Generating report..." : "Download forensic report"}</span>
              </button>
              <button
                type="button"
                className="mml-btn mml-btn--secondary mml-btn--sm"
                onClick={() => setResult(null)}
              >
                Clear results
              </button>
            </div>
          </div>

          {reportError && (
            <div className="mml-alert mml-alert--error dup-banner" role="alert">
              <div>
                <strong>Report error:</strong> {reportError}
              </div>
              <button
                type="button"
                className="mml-btn mml-btn--secondary mml-btn--sm"
                onClick={handleDownloadReport}
              >
                Retry download
              </button>
            </div>
          )}

          <div className="dup-summary-grid">
            <div className="dup-summary-cell">
              <span className="label">Total uploaded</span>
              <span className="dup-summary-val mono">{result.summary.total_images}</span>
            </div>
            <div className="dup-summary-cell">
              <span className="label">Valid images</span>
              <span className="dup-summary-val mono">{result.summary.valid_images}</span>
            </div>
            <div className="dup-summary-cell">
              <span className="label">Failed files</span>
              <span
                className="dup-summary-val mono"
                style={{ color: result.summary.failed_images > 0 ? "var(--fake)" : undefined }}
              >
                {result.summary.failed_images}
              </span>
            </div>
            <div className="dup-summary-cell">
              <span className="label">Comparisons</span>
              <span className="dup-summary-val mono">{result.summary.total_comparisons}</span>
            </div>
            <div className="dup-summary-cell">
              <span className="label">Exact groups</span>
              <span
                className="dup-summary-val mono"
                style={{ color: result.summary.exact_duplicate_groups > 0 ? "var(--real)" : undefined }}
              >
                {result.summary.exact_duplicate_groups}
              </span>
            </div>
            <div className="dup-summary-cell">
              <span className="label">Very similar</span>
              <span
                className="dup-summary-val mono"
                style={{ color: result.summary.very_similar_pairs > 0 ? "var(--uncertain)" : undefined }}
              >
                {result.summary.very_similar_pairs}
              </span>
            </div>
            <div className="dup-summary-cell">
              <span className="label">Potential matches</span>
              <span className="dup-summary-val mono">{result.summary.potentially_similar_pairs}</span>
            </div>
            <div className="dup-summary-cell">
              <span className="label">No strong match</span>
              <span className="dup-summary-val mono">{result.summary.no_match_pairs}</span>
            </div>
          </div>

          <div className="dup-panel">
            <div className="dup-panel__head">
              <div>
                <h3 className="dup-panel__title">Exact duplicates</h3>
                <p className="note">Identical file bytes verified by cryptographic SHA-256 hash comparison.</p>
              </div>
              {result.exact_duplicate_groups.length > 0 && (
                <VerdictBadge
                  band="likely_real"
                  label={`${result.summary.exact_duplicate_groups} group${
                    result.summary.exact_duplicate_groups !== 1 ? "s" : ""
                  }`}
                />
              )}
            </div>

            {result.exact_duplicate_groups.length === 0 ? (
              <p className="note">No byte-for-byte exact duplicate files were detected in this batch.</p>
            ) : (
              result.exact_duplicate_groups.map((group, gIdx) => (
                <div key={group.group_id} className="dup-group">
                  <div className="dup-group__head">
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <VerdictBadge band="likely_real" label="Exact match" />
                      <strong>
                        Group {gIdx + 1} ({group.count} files)
                      </strong>
                    </div>
                    <span className="mono dup-hash" title={group.sha256}>
                      SHA-256: {group.sha256}
                    </span>
                  </div>

                  <div className="dup-group__files">
                    {group.files.map((fname) => {
                      const thumb = previewMap.get(fname);
                      return (
                        <div key={fname} className="dup-group__thumb-card">
                          <div className="dup-group__thumb-box">
                            {thumb ? <img src={thumb} alt={fname} /> : null}
                          </div>
                          <div className="dup-group__thumb-name" title={fname}>
                            {fname}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="dup-panel">
            <div className="dup-panel__head">
              <div>
                <h3 className="dup-panel__title">Visually similar images</h3>
                <p className="note">Pairs sharing structure measured by 64-bit perceptual hashing (distance ≤ 10).</p>
              </div>
              {result.similar_matches.length > 0 && (
                <VerdictBadge
                  band="uncertain"
                  label={`${result.similar_matches.length} pair${result.similar_matches.length !== 1 ? "s" : ""}`}
                />
              )}
            </div>

            {result.similar_matches.length === 0 ? (
              <p className="note">No visually similar pairs were detected within distance ≤ 10.</p>
            ) : (
              <div className="dup-pair-list">
                {result.similar_matches.map((match, idx) => {
                  const thumbA = previewMap.get(match.file_a);
                  const thumbB = previewMap.get(match.file_b);
                  const isVerySimilar = match.classification === "very_similar";
                  return (
                    <div key={`${match.file_a}-${match.file_b}-${idx}`} className="dup-pair-row">
                      <div className="dup-pair-previews">
                        <div className="dup-pair-item">
                          <div className="dup-pair-img">
                            {thumbA && <img src={thumbA} alt={match.file_a} />}
                          </div>
                          <span className="dup-pair-name" title={match.file_a}>
                            {match.file_a}
                          </span>
                        </div>
                        <span className="label">vs</span>
                        <div className="dup-pair-item">
                          <div className="dup-pair-img">
                            {thumbB && <img src={thumbB} alt={match.file_b} />}
                          </div>
                          <span className="dup-pair-name" title={match.file_b}>
                            {match.file_b}
                          </span>
                        </div>
                      </div>

                      <div className="dup-pair-metrics">
                        <div className="dup-pair-sim">
                          <span className="mono dup-sim-val">{match.similarity_percent.toFixed(2)}%</span>
                          <div className="mini-bar" aria-hidden="true" style={{ width: 120 }}>
                            <div
                              className={isVerySimilar ? "v-uncertain" : "v-likely_real"}
                              style={{ width: `${Math.max(0, Math.min(100, match.similarity_percent))}%` }}
                            />
                          </div>
                          <span className="note mono" style={{ fontSize: 12 }}>
                            Hamming {match.hamming_distance} / 64 bits
                          </span>
                        </div>
                        <VerdictBadge
                          band={isVerySimilar ? "uncertain" : "neutral"}
                          label={isVerySimilar ? "Very similar" : "Potentially similar"}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <p className="note" style={{ marginTop: 14 }}>
              Perceptual similarity measures structure and frequency distribution. It does not establish common origin or
              authenticity.
            </p>
          </div>

          {result.no_strong_matches.length > 0 && (
            <Disclosure
              box
              summary="Unmatched pairs (distance > 10)"
              meta={`${result.no_strong_matches.length} pair${result.no_strong_matches.length === 1 ? "" : "s"}`}
            >
              <div className="dup-table-wrap">
                <table className="dup-table">
                  <thead>
                    <tr>
                      <th>Image Pair</th>
                      <th>Hamming Distance</th>
                      <th>Bit Similarity</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.no_strong_matches.map((pair, idx) => (
                      <tr key={`${pair.file_a}-${pair.file_b}-${idx}`}>
                        <td>
                          <strong>{pair.file_a}</strong> <span style={{ color: "var(--ink-soft)" }}>vs</span>{" "}
                          <strong>{pair.file_b}</strong>
                        </td>
                        <td className="mono">{pair.hamming_distance} / 64 bits</td>
                        <td className="mono">{pair.similarity_percent.toFixed(2)}%</td>
                        <td>No strong match</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Disclosure>
          )}

          {result.failed_files.length > 0 && (
            <div className="mml-alert mml-alert--error">
              <strong>Failed files ({result.failed_files.length}):</strong>
              <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>
                {result.failed_files.map((ff, idx) => (
                  <li key={idx}>
                    <strong>{ff.filename}</strong>: {ff.error}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
