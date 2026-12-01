import { useCallback, useEffect, useRef, useState } from "react";
import { analyzeAudio, analyzeImage, analyzeZeroTrueAudio, AnalysisResult, MediaType, startVideoJob } from "./api/client";
import { Analyser, Phase } from "./components/Analyser";
import { Footer, GridBackground, Nav } from "./components/Chrome";
import { DuplicateDetector } from "./components/DuplicateDetector/DuplicateDetector";
import { Sha256Page } from "./features/forensic-utilities/sha256/components/Sha256Page";
import { ExifViewerPage } from "./features/forensic-utilities/exif-viewer/components/ExifViewerPage";
import { FileSignatureAnalyzerPage } from "./features/forensic-utilities/file-signature-analyzer/components/FileSignatureAnalyzerPage";
import type { HexViewerNavigationRequest } from "./features/forensic-utilities/file-signature-analyzer/types/signature.types";
import { HexViewerPage } from "./features/forensic-utilities/hex-viewer/components/HexViewerPage";
import type { HexViewerLaunchContext } from "./features/forensic-utilities/hex-viewer/types/hex-viewer.types";
import {
  type AppView,
  computeHistoryLocationSync,
  computeNavigationTransition,
  resolveViewFromLocation,
} from "./utils/app-navigation";
import { ExternalProviderModal } from "./components/ExternalProviderModal";
import { ExternalResultCard } from "./components/ExternalResultCard";
import { Hero } from "./components/Hero";
import { History } from "./components/History";
import { Limitations } from "./components/Limitations";
import { ModelStats } from "./components/ModelStats";
import { ResultCard } from "./components/ResultCard";
import { StakeholderModal } from "./components/StakeholderModal";
import { StakeholderWorkspace } from "./components/StakeholderWorkspace";
import { TextReveal } from "./components/TextReveal";
import { Workflow } from "./components/Workflow";
import { useAuth } from "./hooks/useAuth";
import { useExternalProviderConfig } from "./hooks/useExternalProviderConfig";
import { useHistory } from "./hooks/useHistory";
import { useJobPolling } from "./hooks/useJobPolling";
import { useModels } from "./hooks/useModels";
import { callExternalProvider, ExternalAnalysisResult } from "./services/externalProvider";
import { normalizeZeroTrueAudio } from "./services/zerotrueAudio";

export default function App() {
  const { models, state, byKey } = useModels();
  const history = useHistory();
  const externalProvider = useExternalProviderConfig();
  const auth = useAuth();

  const [stakeholderModalOpen, setStakeholderModalOpen] = useState(() => {
    return typeof window !== "undefined" && window.location.hash === "#stakeholder-modal";
  });
  const [phase, setPhase] = useState<Phase>({ stage: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [externalResult, setExternalResult] = useState<ExternalAnalysisResult | null>(null);
  const [externalBusy, setExternalBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [invitationMessage, setInvitationMessage] = useState<string | null>(null);

  const [fileName, setFileName] = useState("");
  // The user's original file stays in this tab only, so heatmaps can be drawn over the real face.
  const [resultFile, setResultFile] = useState<File | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);

  const [hexLaunchContext, setHexLaunchContext] = useState<HexViewerLaunchContext | null>(null);

  const [view, setView] = useState<AppView>(() => {
    if (typeof window !== "undefined") {
      return resolveViewFromLocation(window.location);
    }
    return "main";
  });

  const navigateToView = useCallback(
    (
      targetView: AppView,
      options?: { hexLaunchContext?: HexViewerLaunchContext | null }
    ) => {
      const hasExplicitContext = Boolean(options?.hexLaunchContext);
      const locationLike =
        typeof window !== "undefined"
          ? {
              pathname: window.location.pathname,
              search: window.location.search,
              hash: window.location.hash,
            }
          : { pathname: "/", search: "", hash: "" };

      const transition = computeNavigationTransition(targetView, locationLike, {
        preserveHexLaunchContext: hasExplicitContext,
      });

      if (hasExplicitContext && options?.hexLaunchContext) {
        setHexLaunchContext(options.hexLaunchContext);
      } else if (transition.clearHexLaunchContext) {
        setHexLaunchContext(null);
      }

      if (typeof window !== "undefined" && transition.shouldPushHistory) {
        window.history.pushState({ view: transition.view }, "", transition.url);
      }
      setView(transition.view);
    },
    []
  );

  useEffect(() => {
    const syncFromLocation = () => {
      const sync = computeHistoryLocationSync(window.location);
      if (sync.clearHexLaunchContext) {
        setHexLaunchContext(null);
      }
      setView(sync.view);
    };
    window.addEventListener("hashchange", syncFromLocation);
    window.addEventListener("popstate", syncFromLocation);
    return () => {
      window.removeEventListener("hashchange", syncFromLocation);
      window.removeEventListener("popstate", syncFromLocation);
    };
  }, []);

  // Google OAuth callback listener: handles code returned from Google Account chooser
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    const isGoogleCallback =
      window.location.pathname.includes("/oauth/callback") ||
      window.location.pathname.includes("/auth/google/callback") ||
      (code !== null && code.length > 0);

    if (code && isGoogleCallback) {
      const redirectUri = `${window.location.origin}/oauth/callback`;
      const cleanPath = window.location.pathname
        .replace(/\/oauth\/callback/, "")
        .replace(/\/auth\/google\/callback/, "") || "/";
      window.history.replaceState({}, document.title, cleanPath);

      // Retrieve authority chosen before Google redirection
      let targetRole: "public" | "journalist" | "enterprise_admin" | "govt_officer" = "public";
      const sessionRole = sessionStorage.getItem("mml_selected_authority");
      if (
        sessionRole === "govt_officer" ||
        sessionRole === "enterprise_admin" ||
        sessionRole === "journalist"
      ) {
        targetRole = sessionRole;
      } else if (state && state.includes(":::")) {
        const stateRole = state.split(":::")[1];
        if (
          stateRole === "govt_officer" ||
          stateRole === "enterprise_admin" ||
          stateRole === "journalist"
        ) {
          targetRole = stateRole;
        }
      }
      sessionStorage.removeItem("mml_selected_authority");

      auth
        .loginWithGoogle(code, redirectUri, targetRole)
        .then((userProfile) => {
          console.info("Google OAuth login successful:", userProfile.email, "as", userProfile.role);
          setStakeholderModalOpen(false);
        })
        .catch((err: unknown) => {
          console.error("Google OAuth error:", err);
          setError(
            err instanceof Error
              ? err.message
              : "Google OAuth authentication failed. Please retry."
          );
        });
    }
  }, []);

  const job = useJobPolling(jobId);

  const finish = (r: AnalysisResult, name: string) => {
    setExternalResult(null);
    setResult(r);
    history.add(r, name);
    setPhase({ stage: "idle" });
    requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  // Video: mirror job status into the phase, finish on done/failed.
  useEffect(() => {
    if (!jobId) return;
    setPhase({ stage: "job", job });
    if (!job) return;
    if (job.status === "done" && job.result) {
      setJobId(null);
      finish(job.result, fileName);
    } else if (job.status === "failed") {
      setJobId(null);
      setError(job.error ?? "Analysis failed.");
      setPhase({ stage: "idle" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job, jobId]);

  const submit = async (type: MediaType, file: File) => {
    setError(null);
    setResult(null);
    setExternalResult(null);
    setFileName(file.name);
    setResultFile(file);
    setPhase({ stage: "uploading", fraction: 0 });

    const onUpload = (fraction: number) => {
      // When the bytes are sent, image/audio switch to "analysing"; video waits for the 202.
      if (fraction >= 1 && type !== "video") setPhase({ stage: "analysing" });
      else setPhase({ stage: "uploading", fraction });
    };

    try {
      if (type === "video") {
        const j = await startVideoJob(file, onUpload);
        setPhase({ stage: "job", job: j });
        setJobId(j.job_id); // polling takes over
        return;
      }
      const r = type === "image" ? await analyzeImage(file, onUpload) : await analyzeAudio(file, onUpload);
      finish(r, file.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase({ stage: "idle" });
    }
  };

  const submitExternal = async (file: File) => {
    setError(null);
    setResult(null);
    setExternalResult(null);
    setFileName(file.name);
    setResultFile(file);
    setExternalBusy(true);

    try {
      const res = await callExternalProvider(file, externalProvider.config);
      setExternalResult(res);
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setExternalBusy(false);
    }
  };

  const submitZeroTrueAudio = async (file: File, key: string) => {
    setError(null);
    setResult(null);
    setExternalResult(null);
    setFileName(file.name);
    setResultFile(file);
    setPhase({ stage: "uploading", fraction: 0 });
    const started = performance.now();
    try {
      const raw = await analyzeZeroTrueAudio(file, key, (fraction) => {
        setPhase(fraction >= 1 ? { stage: "analysing" } : { stage: "uploading", fraction });
      });
      finish(normalizeZeroTrueAudio(raw, Math.round(performance.now() - started)), file.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase({ stage: "idle" });
    }
  };

  const openSettings = (invitation?: string) => {
    setInvitationMessage(invitation || null);
    setModalOpen(true);
  };

  return (
    <>
      <GridBackground />
      <div className="app">
        <Nav
          state={state}
          user={auth.user}
          onOpenStakeholderModal={() => setStakeholderModalOpen(true)}
          onNavigate={navigateToView}
        />
        <StakeholderWorkspace
          user={auth.user}
          onOpenModal={() => setStakeholderModalOpen(true)}
          onLogout={auth.logout}
        />
        <main>
          {view === "hex" ? (
            <HexViewerPage
              launchContext={hexLaunchContext}
              onNavigate={navigateToView}
            />
          ) : view === "signature" ? (
            <FileSignatureAnalyzerPage
              onNavigate={navigateToView}
              onOpenInHexViewer={(req: HexViewerNavigationRequest) => {
                navigateToView("hex", {
                  hexLaunchContext: {
                    file: req.file,
                    signatureHighlight: {
                      offset: req.highlightOffset,
                      length: req.highlightLength,
                      detectedFormat: req.detectedFormat,
                      signatureHex: req.signatureHex,
                      evidenceBasis: req.evidenceBasis,
                      status: req.status,
                    },
                  },
                });
              }}
            />
          ) : view === "exif" ? (
            <div style={{ background: "#ffffff", minHeight: "100vh" }}>
              <div className="container" style={{ paddingTop: "1.5rem", paddingBottom: "0.5rem", display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
                <a
                  href="#analyse"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToView("main");
                  }}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                    color: "#111827",
                    textDecoration: "none",
                    background: "#f3f4f6",
                    padding: "6px 16px",
                    borderRadius: "9999px",
                    border: "1px solid #e5e7eb",
                    cursor: "pointer",
                  }}
                >
                  ← Back to Deepfake Analyser
                </a>
                <a
                  href="#duplicate-detection"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToView("duplicate");
                  }}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
                    fontSize: "0.875rem",
                    fontWeight: 500,
                    color: "#4b5563",
                    textDecoration: "none",
                    background: "#ffffff",
                    padding: "6px 16px",
                    borderRadius: "9999px",
                    border: "1px solid #e5e7eb",
                    cursor: "pointer",
                  }}
                >
                  Duplicate Image Detector
                </a>
                <a
                  href="#sha256-generator"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToView("sha256");
                  }}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
                    fontSize: "0.875rem",
                    fontWeight: 500,
                    color: "#4b5563",
                    textDecoration: "none",
                    background: "#ffffff",
                    padding: "6px 16px",
                    borderRadius: "9999px",
                    border: "1px solid #e5e7eb",
                    cursor: "pointer",
                  }}
                >
                  SHA-256 Generator
                </a>
              </div>
              <ExifViewerPage
                onNavigateHome={() => navigateToView("main")}
                onNavigateDuplicate={() => navigateToView("duplicate")}
                onNavigateSha256={() => navigateToView("sha256")}
              />
            </div>
          ) : view === "sha256" ? (
            <div style={{ background: "#ffffff", minHeight: "100vh" }}>
              <div className="container" style={{ paddingTop: "1.5rem", paddingBottom: "0.5rem", display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
                <a
                  href="#analyse"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToView("main");
                  }}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                    color: "#111827",
                    textDecoration: "none",
                    background: "#f3f4f6",
                    padding: "6px 16px",
                    borderRadius: "9999px",
                    border: "1px solid #e5e7eb",
                    cursor: "pointer",
                  }}
                >
                  ← Back to Deepfake Analyser
                </a>
                <a
                  href="#duplicate-detection"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToView("duplicate");
                  }}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
                    fontSize: "0.875rem",
                    fontWeight: 500,
                    color: "#4b5563",
                    textDecoration: "none",
                    background: "#ffffff",
                    padding: "6px 16px",
                    borderRadius: "9999px",
                    border: "1px solid #e5e7eb",
                    cursor: "pointer",
                  }}
                >
                  Duplicate Image Detector →
                </a>
                <a
                  href="#exif-viewer"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToView("exif");
                  }}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
                    fontSize: "0.875rem",
                    fontWeight: 500,
                    color: "#4b5563",
                    textDecoration: "none",
                    background: "#ffffff",
                    padding: "6px 16px",
                    borderRadius: "9999px",
                    border: "1px solid #e5e7eb",
                    cursor: "pointer",
                  }}
                >
                  Image Metadata &amp; EXIF Viewer →
                </a>
              </div>
              <Sha256Page
                onNavigateHome={() => navigateToView("main")}
                onNavigateDuplicate={() => navigateToView("duplicate")}
                onNavigateExif={() => navigateToView("exif")}
              />
            </div>
          ) : view === "duplicate" ? (
            <div style={{ background: "#ffffff", minHeight: "100vh" }}>
              <div className="container" style={{ paddingTop: "1.5rem", paddingBottom: "0.5rem", display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
                <a
                  href="#analyse"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToView("main");
                  }}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                    color: "#111827",
                    textDecoration: "none",
                    background: "#f3f4f6",
                    padding: "6px 16px",
                    borderRadius: "9999px",
                    border: "1px solid #e5e7eb",
                    cursor: "pointer",
                  }}
                >
                  ← Back to Deepfake Analyser
                </a>
                <a
                  href="#sha256-generator"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToView("sha256");
                  }}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
                    fontSize: "0.875rem",
                    fontWeight: 500,
                    color: "#4b5563",
                    textDecoration: "none",
                    background: "#ffffff",
                    padding: "6px 16px",
                    borderRadius: "9999px",
                    border: "1px solid #e5e7eb",
                    cursor: "pointer",
                  }}
                >
                  SHA-256 Generator &amp; Comparator →
                </a>
                <a
                  href="#exif-viewer"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToView("exif");
                  }}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
                    fontSize: "0.875rem",
                    fontWeight: 500,
                    color: "#4b5563",
                    textDecoration: "none",
                    background: "#ffffff",
                    padding: "6px 16px",
                    borderRadius: "9999px",
                    border: "1px solid #e5e7eb",
                    cursor: "pointer",
                  }}
                >
                  Image Metadata &amp; EXIF Viewer →
                </a>
              </div>
              <DuplicateDetector />
            </div>
          ) : (
            <>
              <Hero state={state} models={models} />
              <ModelStats byKey={byKey} />
              <Analyser
                phase={phase}
                error={error}
                byKey={byKey}
                onSubmit={submit}
                onZeroTrueSubmit={submitZeroTrueAudio}
                externalConfig={externalProvider.config}
                isExternalConfigured={externalProvider.isConfigured}
                onExternalSubmit={submitExternal}
                onOpenExternalSettings={openSettings}
                isExternalBusy={externalBusy}
              >
                <div ref={resultRef} style={{ scrollMarginTop: 96 }}>
                  {result && <ResultCard result={result} fileName={fileName} file={resultFile} />}
                  {externalResult && (
                    <ExternalResultCard
                      result={externalResult}
                      fileName={fileName}
                      onAnalyseNative={() => resultFile && submit("image", resultFile)}
                    />
                  )}
                </div>
              </Analyser>
              <TextReveal />
              <Workflow />
              <History
                entries={history.entries}
                onClear={history.clear}
                onOpen={(e) => {
                  setError(null);
                  setFileName(e.fileName);
                  setResultFile(null); // History keeps results only, never media
                  setExternalResult(null);
                  setResult(e.result);
                  requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
                }}
              />
              <Limitations byKey={byKey} />
            </>
          )}
        </main>
        <Footer />
      </div>

      <ExternalProviderModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        config={externalProvider.config}
        onSave={externalProvider.save}
        onClear={externalProvider.clear}
        invitationMessage={invitationMessage}
      />

      <StakeholderModal
        isOpen={stakeholderModalOpen}
        onClose={() => setStakeholderModalOpen(false)}
        currentUser={auth.user}
        demoAccounts={auth.demoAccounts}
        onSwitchDemoRole={auth.switchDemoRole}
        onLogin={auth.login}
        onLogout={auth.logout}
      />
    </>
  );
}
