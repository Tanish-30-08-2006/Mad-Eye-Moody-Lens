import { VERDICT_TEXT } from "./config/models";
import { ReportCheck } from "./components/ReportCheck";
import { SharedResult } from "./components/SharedResult";
import { useFeatures } from "./hooks/useFeatures";
import { showResult } from "./lib/motion";
import { takeShared } from "./lib/share";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  analyzeAudio,
  analyzeUrl,
  analyzeBitMindImage,
  analyzeBitMindVideo,
  analyzeImage,
  analyzeZeroTrueAudio,
  AnalysisResult,
  MediaType,
  startVideoJob,
} from "./api/client";
import { Analyser, Phase } from "./components/Analyser";
import { Footer, Nav } from "./components/Chrome";
import { DuplicateDetector } from "./components/DuplicateDetector/DuplicateDetector";
import { Sha256Page } from "./features/forensic-utilities/sha256/components/Sha256Page";
import { ExifViewerPage } from "./features/forensic-utilities/exif-viewer/components/ExifViewerPage";
import { FileSignatureAnalyzerPage } from "./features/forensic-utilities/file-signature-analyzer/components/FileSignatureAnalyzerPage";
import type { HexViewerNavigationRequest } from "./features/forensic-utilities/file-signature-analyzer/types/signature.types";
import { HexViewerPage } from "./features/forensic-utilities/hex-viewer/components/HexViewerPage";
import { type AudioReport, type AudioReview, externalAudioReport, siteAudioReport } from "./features/audio-workbench/evidence";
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
import {
  DetectorsAndTools,
  FaqSection,
  GetStartedSection,
  WhoItsFor,
} from "./components/HomeSections";
import { Limitations } from "./components/Limitations";
import { ModelStats } from "./components/ModelStats";
import { ResultCard } from "./components/ResultCard";
import { StakeholderModal } from "./components/StakeholderModal";
import { StakeholderWorkspace } from "./components/StakeholderWorkspace";
import { Workflow } from "./components/Workflow";
import { ToolSubnav } from "./components/ui";
import { useAuth } from "./hooks/useAuth";
import { useExternalProviderConfig } from "./hooks/useExternalProviderConfig";
import { useHistory } from "./hooks/useHistory";
import { useJobPolling } from "./hooks/useJobPolling";
import { useModels } from "./hooks/useModels";
import {
  callExternalModel,
  ExternalAnalysisResult,
  ExternalModality,
  ExternalModelProfile,
} from "./services/externalProvider";
import { submitBitMindMedia } from "./services/bitmind";
import { normalizeZeroTrueAudio } from "./services/zerotrueAudio";

type AudioUpload = { id: number; controller: AbortController };

export default function App() {
  const { models, state, byKey } = useModels();
  const history = useHistory();
  const [announcement, setAnnouncement] = useState("");
  const features = useFeatures();
  const [sharedId, setSharedId] = useState(() => sharedResultId());
  const [sharedFile, setSharedFile] = useState<File | null>(null);
  useEffect(() => {
    takeShared().then(out => {
      if (out && "file" in out) setSharedFile(out.file);
      else if (out) setError(out.error);
    }).catch(() => setError("The shared file could not be read. Choose it here to retry."));
  }, []);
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
  const [modalModality, setModalModality] = useState<ExternalModality>("image");
  const [invitationMessage, setInvitationMessage] = useState<string | null>(null);

  const [fileName, setFileName] = useState("");
  // The user's original file stays in this tab only, so heatmaps can be drawn over the real face.
  const [resultFile, setResultFile] = useState<File | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);
  const [audioReview, setAudioReview] = useState<AudioReview | null>(null);
  const audioSequence = useRef(0);
  const requestSequence = useRef(0);
  const activeAudio = useRef<AudioUpload | null>(null);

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
      setSharedId(sharedResultId());
      setView(transition.view);
    },
    []
  );

  useEffect(() => {
    const syncFromLocation = () => {
      setSharedId(sharedResultId());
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

  const discardAudioReview = () => {
    setAudioReview(null);
    const previous = activeAudio.current;
    activeAudio.current = null;
    if (previous) {
      previous.controller.abort();
      setPhase({ stage: "idle" });
      setExternalBusy(false);
    }
  };
  useEffect(() => () => activeAudio.current?.controller.abort(), []);

  const startMediaUpload = (type: MediaType) => {
    discardAudioReview();
    if (type !== "audio") return null;
    const upload = { id: ++audioSequence.current, controller: new AbortController() };
    activeAudio.current = upload;
    return upload;
  };
  const finishAudio = (upload: AudioUpload, file: File, report: AudioReport) => {
    activeAudio.current = null;
    setAudioReview({ id: upload.id, file, report });
  };

  const finish = (r: AnalysisResult, name: string, file: File | null) => {
    setExternalResult(null);
    setResult(r);
    setAnnouncement(`Analysis finished: ${VERDICT_TEXT[r.verdict].title}, ${Math.round(r.fake_probability * 100)} percent.`);
    void history.add(r, name, file);
    setPhase({ stage: "idle" });
    requestAnimationFrame(() => showResult(resultRef.current));
  };

  // Video: mirror job status into the phase, finish on done/failed.
  useEffect(() => {
    if (!jobId) return;
    setPhase({ stage: "job", job });
    if (!job) return;
    if (job.status === "done" && job.result) {
      setJobId(null);
      finish(job.result, fileName, resultFile);
    } else if (job.status === "failed") {
      setJobId(null);
      setError(job.error ?? "Analysis failed.");
      setPhase({ stage: "idle" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job, jobId]);

  const submit = async (type: MediaType, file: File, useSsl = false) => {
    const request = ++requestSequence.current;
    const audio = startMediaUpload(type);
    const signal = audio?.controller.signal;
    setError(null);
    setResult(null);
    setExternalResult(null);
    setFileName(file.name);
    setResultFile(file);
    setPhase({ stage: "uploading", fraction: 0 });

    const onUpload = (fraction: number) => {
      if (request !== requestSequence.current || signal?.aborted) return;
      // When the bytes are sent, image/audio switch to "analysing"; video waits for the 202.
      if (fraction >= 1 && type !== "video") setPhase({ stage: "analysing" });
      else setPhase({ stage: "uploading", fraction });
    };

    try {
      if (type === "video") {
        const j = await startVideoJob(file, onUpload);
        if (request !== requestSequence.current) return;
        setPhase({ stage: "job", job: j });
        setJobId(j.job_id); // polling takes over
        return;
      }
      const r = type === "image" ? await analyzeImage(file, onUpload) : await analyzeAudio(file, onUpload, { signal }, useSsl);
      if (request !== requestSequence.current || signal?.aborted) return;
      if (audio) finishAudio(audio, file, siteAudioReport(r, "official"));
      finish(r, file.name, file);
    } catch (e) {
      if (request !== requestSequence.current || signal?.aborted) return;
      if (audio) activeAudio.current = null;
      setError(e instanceof Error ? e.message : String(e));
      setPhase({ stage: "idle" });
    }
  };

  /** E4: the server downloads the link, then it is an ordinary job (any media type). */
  const submitUrl = async (url: string) => {
    const request = ++requestSequence.current;
    discardAudioReview();
    setError(null);
    setResult(null);
    setExternalResult(null);
    setFileName(new URL(url).pathname.split("/").pop() || "Linked media");
    setResultFile(null); // nothing local to draw heatmaps over
    setPhase({ stage: "fetching" });
    try {
      const j = await analyzeUrl({ url });
      if (request !== requestSequence.current) return;
      setPhase({ stage: "job", job: j });
      setJobId(j.job_id);
    } catch (e) {
      if (request !== requestSequence.current) return;
      setError(e instanceof Error ? e.message : String(e));
      setPhase({ stage: "idle" });
    }
  };

  const submitExternal = async (file: File, profile: ExternalModelProfile) => {
    const request = ++requestSequence.current;
    const audio = startMediaUpload(profile.modality);
    const signal = audio?.controller.signal;
    setError(null);
    setResult(null);
    setExternalResult(null);
    setFileName(file.name);
    setResultFile(file);
    setExternalBusy(true);

    try {
      const res = await callExternalModel(file, profile);
      if (request !== requestSequence.current || signal?.aborted) return;
      if (!profile.verified) {
        externalProvider.markProfileVerified(profile.id);
      }
      setExternalResult(res);
      if (audio) finishAudio(audio, file, externalAudioReport(res));
      void history.addExternal(res, file);
      requestAnimationFrame(() => showResult(resultRef.current));
    } catch (e) {
      if (request !== requestSequence.current || signal?.aborted) return;
      if (audio) activeAudio.current = null;
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (request === requestSequence.current && !signal?.aborted) setExternalBusy(false);
    }
  };

  const submitZeroTrueAudio = async (file: File, key: string) => {
    const request = ++requestSequence.current;
    const audio = startMediaUpload("audio")!;
    const signal = audio.controller.signal;
    setError(null);
    setResult(null);
    setExternalResult(null);
    setFileName(file.name);
    setResultFile(file);
    setPhase({ stage: "uploading", fraction: 0 });
    const started = performance.now();
    try {
      const raw = await analyzeZeroTrueAudio(file, key, (fraction) => {
        if (request === requestSequence.current && !signal.aborted) setPhase(fraction >= 1 ? { stage: "analysing" } : { stage: "uploading", fraction });
      }, { signal });
      if (request !== requestSequence.current || signal.aborted) return;
      const result = normalizeZeroTrueAudio(raw, Math.round(performance.now() - started));
      finishAudio(audio, file, siteAudioReport(result, "zerotrue"));
      finish(result, file.name, file);
    } catch (e) {
      if (request !== requestSequence.current || signal.aborted) return;
      activeAudio.current = null;
      setError(e instanceof Error ? e.message : String(e));
      setPhase({ stage: "idle" });
    }
  };

  const submitBitMind = async (mediaType: MediaType, file: File, rawKey: string) => {
    if (phase.stage !== "idle" || externalBusy) return;
    discardAudioReview();
    setError(null);
    setResult(null);
    setExternalResult(null);
    setFileName(file.name);
    setResultFile(file);
    setPhase({ stage: "uploading", fraction: 0 });
    try {
      const normalized = await submitBitMindMedia(
        mediaType,
        file,
        rawKey,
        { image: analyzeBitMindImage, video: analyzeBitMindVideo },
        (fraction) => {
          setPhase(fraction >= 1 ? { stage: "analysing" } : { stage: "uploading", fraction });
        }
      );
      setExternalResult(normalized);
      void history.addExternal(normalized, file);
      setPhase({ stage: "idle" });
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase({ stage: "idle" });
    }
  };

  const openSettings = (modality: ExternalModality = "image", invitation?: string) => {
    setModalModality(modality);
    setInvitationMessage(invitation || null);
    setModalOpen(true);
  };

  return (
    <>
      <a className="mml-skip-link" href="#main-content">
        Skip to main content
      </a>
      <div className="app">
        <Nav
          state={state}
          user={auth.user}
          currentView={view}
          onOpenStakeholderModal={() => setStakeholderModalOpen(true)}
          onNavigate={navigateToView}
          onLogout={auth.logout}
        />
        <StakeholderWorkspace
          user={auth.user}
          onOpenModal={() => setStakeholderModalOpen(true)}
          onLogout={auth.logout}
        />
        <main id="main-content">
          <p className="sr-only" role="status">{announcement}</p>
          {sharedId ? (
            <SharedResult key={sharedId} id={sharedId} />
          ) : view === "hex" ? (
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
            <div className="utility-page">
              <div className="container">
                <ToolSubnav current="exif" onNavigate={navigateToView} />
                <ExifViewerPage
                  onNavigateHome={() => navigateToView("main")}
                  onNavigateDuplicate={() => navigateToView("duplicate")}
                  onNavigateSha256={() => navigateToView("sha256")}
                />
              </div>
            </div>
          ) : view === "sha256" ? (
            <div className="utility-page">
              <div className="container">
                <ToolSubnav current="sha256" onNavigate={navigateToView} />
                <Sha256Page
                  onNavigateHome={() => navigateToView("main")}
                  onNavigateDuplicate={() => navigateToView("duplicate")}
                  onNavigateExif={() => navigateToView("exif")}
                />
              </div>
            </div>
          ) : view === "duplicate" ? (
            <div className="utility-page">
              <div className="container">
                <ToolSubnav current="duplicate" onNavigate={navigateToView} />
                <DuplicateDetector backendState={state} />
              </div>
            </div>
          ) : (
            <>
              <Hero state={state} models={models} />
              <Analyser
                features={features}
                onSubmitUrl={submitUrl}
                sharedFile={sharedFile}
                phase={phase}
                error={error}
                byKey={byKey}
                backendState={state}
                onSubmit={submit}
                onZeroTrueSubmit={submitZeroTrueAudio}
                onBitMindSubmit={submitBitMind}
                onClearError={() => setError(null)}
                externalProfiles={externalProvider.profiles}
                activeSelections={externalProvider.selections}
                onSelectModel={externalProvider.setActiveSelection}
                onExternalSubmit={submitExternal}
                onOpenExternalSettings={openSettings}
                isExternalBusy={externalBusy}
                audioReview={audioReview}
                onAudioSelectionChange={discardAudioReview}
              >
                {workbench => (
                  <div ref={resultRef} style={{ scrollMarginTop: 96 }}>
                    {result && <ResultCard result={result} fileName={fileName} file={resultFile} showSegmentChart={!workbench} />}
                    {externalResult && (
                      <ExternalResultCard
                        result={externalResult}
                        fileName={fileName}
                        onAnalyseNative={
                          resultFile ? () => submit(externalResult.modality, resultFile) : undefined
                        }
                      />
                    )}
                    {workbench}
                  </div>
                )}
              </Analyser>
              <DetectorsAndTools onNavigate={navigateToView} />
              <ModelStats byKey={byKey} backendState={state} />
              <WhoItsFor onOpenModal={() => setStakeholderModalOpen(true)} />
              <Workflow />
              {history.storageError && <p role="alert" className="note">{history.storageError}</p>}
              <History
                models={models}
                persistent={history.persistent}
                privateMode={history.privateMode}
                onPrivateMode={history.setPrivateMode}
                onRemove={history.remove}
                onExport={history.exportAll}
                entries={history.entries}
                onClear={history.clear}
                onOpen={(e) => {
                  // Ignore late upload responses as well as an already-running job.
                  requestSequence.current++;
                  discardAudioReview();
                  setExternalBusy(false);
                  setJobId(null);
                  setPhase({ stage: "idle" });
                  setError(null);
                  setFileName(e.fileName);
                  setResultFile(null); // History keeps results only, never media
                  setExternalResult(e.external ?? null);
                  setResult(e.result ?? null);
                  requestAnimationFrame(() => showResult(resultRef.current));
                }}
              />
              <ReportCheck />
              <Limitations byKey={byKey} />
              <FaqSection />
              <GetStartedSection onOpenModal={() => setStakeholderModalOpen(true)} />
            </>
          )}
        </main>
        <Footer onNavigate={navigateToView} />
      </div>

      <ExternalProviderModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        profiles={externalProvider.profiles}
        initialModality={modalModality}
        onSaveProfile={externalProvider.addOrUpdateProfile}
        onDeleteProfile={externalProvider.deleteProfile}
        onToggleProfile={externalProvider.toggleProfileEnabled}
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

function sharedResultId() {
  return /^#\/result\/([a-f0-9]{32})$/.exec(window.location.hash)?.[1] ?? null;
}
