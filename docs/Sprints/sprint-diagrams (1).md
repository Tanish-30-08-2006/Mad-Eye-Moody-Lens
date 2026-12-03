# Mad-Eye Moody Lens — Sequence and Class Diagrams per Sprint

Diagrams are Mermaid. Paste any block into https://mermaid.live or render with `mmdc`.
Sprints 2–4 are drawn from the actual source (`functional-ui-models-backend`, `Browser_Extension`, `telegram-bot`); Sprint 1 is a design-level (domain) model.

---

## Sprint 1 — Requirements and System Design

### Class diagram (domain model)

```mermaid
classDiagram
    direction LR

    class User {
        <<abstract>>
        +submitMedia(media) AnalysisRequest
        +viewResult(analysisId) AnalysisResult
    }
    class Guest
    class Journalist
    class SocialMediaPlatform
    class GovernmentOfficial

    class MediaUpload {
        +mediaType: image | audio | video
        +format: str
        +sizeBytes: int
        +validate() bool
    }

    class AnalysisRequest {
        +requestId: str
        +createdAt: datetime
        +status: queued | running | done | failed
    }

    class DetectionModel {
        +name: str
        +mediaType: str
        +predict(media) float
    }

    class AnalysisResult {
        +analysisId: str
        +verdict: likely_real | uncertain | likely_fake
        +fakeProbability: float
        +expiresAt: datetime
    }

    class Explanation {
        +faceBoxes: list
        +heatmaps: list
    }

    class Report {
        +reportId: str
        +export(format) file
    }

    User <|-- Guest
    User <|-- Journalist
    User <|-- SocialMediaPlatform
    User <|-- GovernmentOfficial
    User "1" --> "0..*" AnalysisRequest : submits
    AnalysisRequest "1" *-- "1" MediaUpload
    AnalysisRequest "1" --> "1..*" DetectionModel : uses
    AnalysisRequest "1" --> "0..1" AnalysisResult : produces
    AnalysisResult "1" o-- "0..1" Explanation
    AnalysisResult "1" --> "0..*" Report : summarised in
```

### Sequence diagram (core use case: analyse a media file)

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as Client (Web / Extension / Bot)
    participant API as Backend API
    participant Val as Validator
    participant Det as Detection pipeline
    participant Store as Result store

    User->>UI: select image, audio or video
    UI->>API: POST media for analysis
    API->>Val: check format, size and content
    alt invalid media
        Val-->>API: rejection reason
        API-->>UI: error (415 / 413 / 422)
        UI-->>User: show error
    else valid media
        Val-->>API: accepted
        API->>Det: run detection models
        Det-->>API: scores and verdict
        API->>Store: save result with expiry
        API-->>UI: AnalysisResult
        UI-->>User: verdict and confidence
    end
```

---

## Sprint 2 — Backend and AI Detection

### Class diagram

```mermaid
classDiagram
    direction TB

    class routes {
        <<module api/routes.py>>
        +analyze_image(file) AnalysisResult
        +analyze_audio(file) AnalysisResult
        +analyze_video(file) JobStatus
        +get_job(job_id) JobStatus
        +cancel_job(job_id)
        +get_explanation(analysis_id) Explanation
        +compare_duplicates(files) DuplicateCompareResponse
    }
    class uploads {
        <<module core/uploads.py>>
        +save_upload(file, kind) SavedUpload
    }
    class ratelimit {
        <<module core/ratelimit.py>>
        +check_rate_limit(request, bucket)
    }
    class dispatch {
        <<module services/dispatch.py>>
        +ensure_capacity(queue)
        +run_fast(saved) AnalysisResult
        +start_video(saved) JobStatus
        +cancel_video(job_id)
    }
    class jobs {
        <<module services/jobs.py>>
        +create_job() tuple
        +mark_running(job_id)
        +mark_done(job_id)
        +mark_failed(job_id, message)
        +get_job(job_id) JobStatus
    }
    class ProgressReporter {
        <<class in services/jobs.py>>
        +progress(value)
        +stage(name)
        +cancelled() bool
    }
    class tasks {
        <<Celery worker/tasks.py>>
        +analyze_fast(media_type, upload_key, analysis_id)
        +analyze_video(job_id, upload_key, analysis_id)
        +purge_expired()
    }
    class pipelines {
        <<module services/pipelines.py>>
        +run_image(path, analysis_id) PipelineOutput
        +run_audio(path, analysis_id) PipelineOutput
        +run_video(path, analysis_id) PipelineOutput
    }
    class results {
        <<module services/results.py>>
        +save_output(out) AnalysisResult
        +get_result(analysis_id) AnalysisResult
        +get_explanation(analysis_id) Explanation
    }
    class verdict {
        <<module services/verdict.py>>
        +verdict_for(p) Verdict
        +aggregate(scores) float
    }
    class duplicate_detector {
        <<module services/duplicate_detector.py>>
        +compare_batch(files) DuplicateCompareResponse
        +calculate_hamming_distance(h1, h2) int
        +classify_similarity(distance) str
    }

    class Detector {
        <<abstract>>
        +name: str
        +media_type: str
        +ensure_loaded()
        +load()*
    }
    class HFImageDetector {
        +predict_pil(img) float
    }
    class HFAudioDetector {
        +predict(path) DetectionResult
    }
    class EfficientNetFaceDetector {
        +detect(img) list~FaceScore~
        +explain(faces) list~ndarray~
    }
    class VideoDetector {
        +n_frames: int
        +analyse(path, progress, cancelled) VideoAnalysis
    }
    class registry {
        <<module detectors/registry.py>>
        +get_registry() dict
        +load_for_queues(queues)
    }

    class Analysis {
        <<table analyses>>
        +id: UUID
        +media_type: str
        +verdict: str
        +fake_probability: float
        +expires_at: datetime
    }
    class Job {
        <<table jobs>>
        +id: UUID
        +status: queued | running | done | failed
        +progress: float
        +analysis_id: UUID
    }

    routes ..> ratelimit : checks
    routes ..> uploads : validates upload
    routes ..> dispatch : submits work
    routes ..> duplicate_detector : compares images
    dispatch ..> jobs : tracks video jobs
    dispatch ..> tasks : enqueues on Redis
    tasks ..> pipelines : runs
    tasks ..> jobs : updates progress
    pipelines ..> registry : gets detectors
    pipelines ..> verdict : scores to verdict
    tasks ..> results : saves output
    tasks ..> ProgressReporter : creates
    results ..> Analysis : writes
    jobs ..> Job : writes

    Detector <|-- HFImageDetector
    Detector <|-- HFAudioDetector
    Detector <|-- EfficientNetFaceDetector
    Detector <|-- VideoDetector
    VideoDetector o-- EfficientNetFaceDetector : shares face detector
    registry ..> Detector : builds once per process
```

### Sequence diagram (image analysis through the queue)

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant API as FastAPI routes
    participant RL as ratelimit
    participant Up as uploads
    participant Disp as dispatch
    participant Redis
    participant W as Celery worker (tasks.analyze_fast)
    participant Pipe as pipelines.run_image
    participant Det as Image and face detectors
    participant Res as results
    participant DB as PostgreSQL

    Client->>API: POST /api/v1/analyze/image
    API->>RL: check_rate_limit
    alt rate limit exceeded
        API-->>Client: 429
    end
    API->>Disp: ensure_capacity(inference.fast)
    Disp->>Redis: worker heartbeats and queue length
    alt no worker ready or queue full
        API-->>Client: 503
    end
    API->>Up: save_upload(file, image)
    Note over Up: 10 MB cap (413)<br/>magic bytes (415)<br/>Pillow verify and pixel cap (422)
    Up-->>API: SavedUpload
    API->>Disp: run_fast(saved)
    Disp->>Redis: enqueue analyze_fast
    Redis-->>W: deliver task
    W->>Pipe: run_image(path, analysis_id)
    Pipe->>Det: predict_pil(img)
    Det-->>Pipe: fake probability
    Pipe->>Det: face.detect(img)
    Det-->>Pipe: FaceScore list
    opt faces found
        Pipe->>Det: face.explain(faces) Grad-CAM
        Det-->>Pipe: attention maps
    end
    Pipe->>Pipe: aggregate scores and verdict_for
    Pipe-->>W: PipelineOutput
    W->>Res: save_output(out)
    Res->>DB: upsert analyses row (expires in 7 days)
    W-->>Redis: result
    alt no answer within 30 s
        Disp->>Redis: revoke task
        API-->>Client: 504
    else result received
        Redis-->>Disp: result
    end
    Disp-->>API: AnalysisResult
    API-->>Client: 200 AnalysisResult
```

### Sequence diagram (video job with progress and cancel)

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant API as FastAPI routes
    participant Disp as dispatch
    participant Jobs as jobs
    participant Redis
    participant W as Celery worker (tasks.analyze_video)
    participant PR as ProgressReporter
    participant Pipe as pipelines.run_video
    participant Res as results
    participant DB as PostgreSQL

    Client->>API: POST /api/v1/analyze/video
    API->>Disp: start_video(saved)
    Disp->>Jobs: create_job()
    Jobs->>DB: insert job (queued)
    Jobs->>Redis: hset job:id status queued
    Disp->>Redis: enqueue analyze_video
    API-->>Client: 202 JobStatus (job_id)
    Redis-->>W: deliver task
    W->>PR: ProgressReporter(job_id)
    W->>Jobs: mark_running(job_id)
    W->>Pipe: run_video(path, analysis_id, progress, stage, cancelled)

    par worker processes the video
        loop each sampled frame
            Pipe->>PR: progress(value) throttled to 0.25 s
            PR->>Redis: hset job:id progress
            Pipe->>PR: cancelled()
            PR->>Redis: hget job:id cancel
        end
    and client polls for status
        loop every 1.5 s
            Client->>API: GET /api/v1/jobs/{id}
            API->>Jobs: get_job(id)
            Jobs->>Redis: read live status and progress
            Jobs-->>API: JobStatus
            API-->>Client: status, progress, stage
        end
    end

    alt client cancels
        Client->>API: DELETE /api/v1/jobs/{id}
        API->>Disp: cancel_video(id)
        Disp->>Jobs: request_cancel(id)
        Jobs->>Redis: hset job:id cancel 1
        Note over Jobs: if still queued, job is failed at once<br/>and the Celery task is revoked
        API-->>Client: 204
        Pipe-->>W: cancelled signal seen
        W->>Jobs: mark_failed(Cancelled)
    else analysis finishes
        Pipe-->>W: PipelineOutput
        W->>Res: save_output(out)
        Res->>DB: upsert analyses row
        W->>Jobs: mark_done(job_id)
    end
```

---

## Sprint 3 — Website and Forensic Tools

### Class diagram A (analysis workspace: upload, results, history, external provider)

```mermaid
classDiagram
    direction LR

    class App {
        <<React component>>
        -phase: Phase
        -result: AnalysisResult
        -view: main | duplicate | sha256 | exif
        +submit(type, file)
        +submitExternal(file)
        +finish(result, name)
    }
    class Analyser {
        <<component>>
    }
    class ResultCard {
        <<component>>
    }
    class HeatmapPanel {
        <<component>>
    }
    class ModelStats {
        <<component>>
    }
    class History {
        <<component>>
    }
    class ExternalProviderModal {
        <<component>>
    }
    class ExternalResultCard {
        <<component>>
    }

    class client {
        <<module api/client.ts>>
        +analyzeImage(file, progress)
        +analyzeAudio(file, progress)
        +startVideoJob(file, progress)
        +getJob(id) JobStatus
        +getExplanation(id) Explanation
        +listModels() ModelInfo list
    }
    class ApiError {
        +status: int
    }
    class useJobPolling {
        <<hook>>
    }
    class useHistory {
        <<hook>>
        +entries: HistoryEntry list
        +add(result, fileName)
        +clear()
    }
    class useModels {
        <<hook>>
    }
    class useExternalProviderConfig {
        <<hook>>
    }
    class externalProvider {
        <<service>>
        +validateExternalConfig(config)
        +callExternalProvider(file, config)
        +normalizeExternalResponse(raw, config)
        +testExternalProvider(config)
    }

    App *-- Analyser
    App *-- ResultCard
    App *-- ModelStats
    App *-- History
    App *-- ExternalProviderModal
    App *-- ExternalResultCard
    ResultCard *-- HeatmapPanel : when explanation available

    App ..> client : submit calls
    App ..> useJobPolling
    App ..> useHistory
    App ..> useModels
    App ..> useExternalProviderConfig
    App ..> externalProvider : submitExternal
    useJobPolling ..> client : getJob
    useModels ..> client : listModels
    HeatmapPanel ..> client : getExplanation
    client ..> ApiError : throws
    ExternalProviderModal ..> externalProvider : test connection
```

### Class diagram B (forensic tools: duplicate detector, SHA-256, EXIF)

```mermaid
classDiagram
    direction LR

    class App {
        <<React component>>
        -view: main | duplicate | sha256 | exif
    }

    class DuplicateDetector {
        <<component>>
        +handleFiles(files)
        +removeImage(id)
        +clearAll()
        +handleDownloadReport()
    }
    class client {
        <<module api/client.ts>>
        +compareDuplicates(files) DuplicateCompareResponse
    }
    class reportGenerator {
        <<module reportGenerator.ts>>
        +buildForensicReport(options) ReportGenerationResult
        +downloadForensicReport(options)
        +generateReportId() str
    }

    class Sha256Page {
        <<component>>
    }
    class useSha256 {
        <<hook>>
    }
    class sha256_service {
        +hashFile(file, options) str
        +hashText(text) str
        +computeBufferHash(data) str
    }
    class manifest_service {
        +createManifest(files) Sha256Manifest
        +validateManifestJson(json)
        +verifyFilesAgainstManifest(files, manifest)
    }

    class ExifViewerPage {
        <<component>>
    }
    class useExifMetadata {
        <<hook>>
    }
    class metadata_extractor {
        +extractMetadataFromFile(file) Metadata
    }
    class gps_converter {
        +dmsToDecimal(dms, ref) float
        +parseAndValidateGps(raw)
    }

    App *-- DuplicateDetector
    App *-- Sha256Page
    App *-- ExifViewerPage

    DuplicateDetector ..> client : compareDuplicates
    DuplicateDetector ..> reportGenerator : PDF report
    Sha256Page ..> useSha256
    useSha256 ..> sha256_service
    Sha256Page ..> manifest_service
    ExifViewerPage ..> useExifMetadata
    useExifMetadata ..> metadata_extractor
    metadata_extractor ..> gps_converter
```

### Sequence diagram (Duplicate Image Detector with PDF report)

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as DuplicateDetector.tsx
    participant C as api/client.ts
    participant API as POST /duplicate-detection/compare
    participant DD as duplicate_detector.compare_batch
    participant RG as reportGenerator (jsPDF)

    User->>UI: select 2 to 20 images
    UI->>C: compareDuplicates(files)
    C->>API: multipart upload
    API->>DD: compare_batch(files)
    alt fewer than 2 or more than 20 images
        DD-->>API: AnalysisError 400
        API-->>UI: error message
    end
    loop each file
        DD->>DD: check 10 MB limit, verify image, pixel cap
        DD->>DD: compute SHA-256 and perceptual hash
        Note over DD: invalid files go to failed_files<br/>total request over 200 MB is rejected
    end
    DD->>DD: group identical SHA-256 as exact duplicates
    DD->>DD: pHash Hamming distance for remaining pairs
    Note over DD: 0 to 5 very_similar<br/>6 to 10 potentially_similar<br/>above 10 no strong match
    DD-->>API: DuplicateCompareResponse
    API-->>C: 200 JSON
    C-->>UI: groups, similar matches, failed files
    UI-->>User: grouped results
    User->>UI: click Download report
    UI->>RG: downloadForensicReport(options)
    RG->>RG: buildForensicReport (report id, timestamp, tables)
    RG-->>User: PDF file
```

---

## Sprint 4 — Chrome Extension, Telegram Bot and Release

### Class diagram A (Chrome extension)

```mermaid
classDiagram
    direction LR

    class content_js {
        <<content script>>
        -queue: candidate list
        -MAX_CONCURRENT = 2
        +scanRoot(root)
        sends ANALYZE_IMAGE
        sends SCAN_VIDEO
        handles DS_SCAN_NOW
    }
    class popup_js {
        <<extension page>>
        sends SCAN_CURRENT_TAB
        sends ENABLE_SCANNING
        sends SET_ACTIVE_PROVIDER
    }
    class sidepanel_js {
        <<extension page>>
        sends ANALYZE_IMAGE
        sends SCAN_VIDEO
        sends GET_HISTORY
        sends AUDIO_TRIGGER_DEEP_ANALYSIS
    }
    class options_js {
        <<extension page>>
        sends SAVE_MOODYLENS_SERVER_CONFIG
        sends TEST_MOODYLENS_SERVER
        sends SAVE_API_KEY
        sends TEST_CUSTOM_PROVIDER
    }
    class background_js {
        <<MV3 service worker>>
        -cache: Map (TTL 24 h)
        -activeApiRequests: int (limit 3)
        +onMessage(message, sender)
        +analyzeImage(image, source, provider)
        +scanVideo(payload, sender)
        +makeCacheKey(image, settings, provider) str
    }
    class moodylens_client {
        <<provider module>>
        +analyzeBlob(kind, blob, cfg)
        +analyzeVideoBlob(blob, cfg, onProgress)
        +checkServer(cfg)
        +fetchExplanation(id, cfg)
    }
    class ProviderEngine {
        <<provider module>>
        +validateCustomConfig(config)
        +normalizeCustomResponse(raw, config)
        +normalizeBitMindResponse(raw)
    }
    class zerotrue_client {
        <<audio provider>>
        +callZeroTrueAudioApi(wavBlob, apiKey)
        +testZeroTrueApiKey(apiKey)
        +parseZeroTrueResponse(data, latencyMs)
    }
    class audio_manager {
        <<audio module>>
        +startMonitoring(tabId)
        +stopMonitoring()
        +startTabPlaybackCapture(tabId, maxDurationSec)
        +triggerDeepAnalysis(params)
        +getStatus()
    }
    class AudioRiskEngine
    class AudioSession
    class chrome_storage {
        <<chrome.storage.local>>
        settings
        history
        verification state
    }
    class MoodyLensAPI {
        <<external /api/v1>>
    }
    class BitMind {
        <<external provider>>
    }
    class ZeroTrue {
        <<external provider>>
    }
    class CustomREST {
        <<external provider>>
    }

    content_js --> background_js : messages
    popup_js --> background_js : messages
    sidepanel_js --> background_js : messages
    options_js --> background_js : messages
    background_js --> chrome_storage : reads and writes
    background_js ..> moodylens_client
    background_js ..> ProviderEngine
    background_js ..> zerotrue_client
    background_js ..> audio_manager
    audio_manager *-- AudioRiskEngine
    audio_manager *-- AudioSession
    moodylens_client --> MoodyLensAPI : HTTPS
    ProviderEngine --> BitMind
    ProviderEngine --> CustomREST
    zerotrue_client --> ZeroTrue
```

### Class diagram B (Telegram bot)

```mermaid
classDiagram
    direction LR

    class bot_py {
        <<Telegram handlers>>
        +cmd_start(update, context)
        +cmd_help(update, context)
        +cmd_privacy(update, context)
        +cmd_status(update, context)
        +on_media(update, context)
        -run_video(message, context, data)
    }
    class MoodyLensClient {
        +analyze(kind, data) dict
        +start_video(data) dict
        +job(job_id) dict
        +cancel(job_id)
        +wait_for_video(job_id, on_progress)
        +ready() tuple
        +models() list
    }
    class UserLimiter {
        +per_window: int
        +allow(user_id) bool
        +begin_video(user_id) bool
        +end_video(user_id)
    }
    class BotSettings {
        <<frozen dataclass>>
        +token: str
        +api_base_url: str
        +api_key: str
        +requests_per_min: int = 6
        +video_timeout_s: int = 360
        +max_download_mb: int = 20
        +allowed_chat_ids: frozenset
    }
    class format_py {
        <<module>>
        +format_result(result) str
        +format_progress(job) str
        +format_status(ready, body, models) str
    }
    class ApiError {
        +status: int
        +retry_after: int
    }
    class MoodyLensAPI {
        <<external /api/v1>>
    }

    bot_py ..> BotSettings
    bot_py ..> UserLimiter
    bot_py ..> MoodyLensClient
    bot_py ..> format_py
    MoodyLensClient ..> ApiError : raises
    MoodyLensClient --> MoodyLensAPI : HTTPS
```

### Sequence diagram (Telegram bot: image, audio or video analysis)

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant TG as Telegram
    participant Bot as bot.py on_media
    participant Lim as UserLimiter
    participant Cl as MoodyLensClient
    participant API as Moody Lens API
    participant Fmt as format_py

    User->>TG: send photo, voice note, audio or video
    TG->>Bot: update
    alt chat not in allowed list
        Bot-->>User: This bot is private
    else no supported media
        Bot-->>User: Please send a photo, audio or video
    else file larger than download limit (20 MB)
        Bot-->>User: Telegram only lets bots download files up to 20 MB
    else user over requests per minute
        Bot->>Lim: allow(user_id) returns false
        Bot-->>User: Please wait a minute
    else video and previous video still running
        Bot->>Lim: begin_video(user_id) returns false
        Bot-->>User: Previous video is still being analysed
    else request accepted
        Bot->>TG: get_file and download bytes
        alt image or audio
            Bot->>Cl: analyze(kind, data)
            Cl->>API: POST /api/v1/analyze/image or audio
            API-->>Cl: AnalysisResult
            Cl-->>Bot: result dict
            Bot->>Fmt: format_result(result)
            Bot-->>User: verdict message
        else video
            Bot-->>User: Uploading the video
            Bot->>Cl: start_video(data)
            Cl->>API: POST /api/v1/analyze/video
            API-->>Cl: job_id
            loop until done or failed
                Bot->>Cl: wait_for_video polls job(job_id)
                Cl->>API: GET /api/v1/jobs/{id}
                API-->>Cl: status and progress
                Bot->>User: edit progress message
            end
            Bot->>Fmt: format_result(result)
            Bot-->>User: verdict message
        end
    end
    opt API refused the file (ApiError)
        Bot-->>User: friendly error text
    end
    Bot->>Lim: end_video(user_id) for video and prune
```

### Sequence diagram (Chrome extension: Check this page)

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Popup as popup.js
    participant SW as background.js
    participant CS as content.js
    participant Store as chrome.storage.local
    participant ML as moodylens_client.js
    participant API as Moody Lens API

    User->>Popup: click Check this page
    Popup->>SW: SCAN_CURRENT_TAB
    SW->>Store: read settings
    alt provider not usable or page not http(s)
        SW-->>Popup: error
    end
    SW->>CS: inject script and send DS_SCAN_NOW
    CS->>CS: find visible image candidates
    loop at most 2 images in flight
        CS->>SW: ANALYZE_IMAGE
        SW->>SW: makeCacheKey (SHA-256)
        alt cache hit (24 h)
            SW-->>CS: cached result
        else new image
            SW->>SW: load blob (public hosts only, size bounded)
            SW->>ML: analyzeBlob(image, blob, cfg)
            ML->>API: POST /api/v1/analyze/image
            API-->>ML: AnalysisResult
            ML-->>SW: image response
            SW->>Store: cache and save history
            SW-->>CS: result
        end
        CS->>CS: overlay verdict badge on image
    end
    CS-->>SW: scan stats
    SW-->>Popup: ok
    Popup-->>User: scanner active
```

### Deployment diagram (Docker Compose, `docker-compose.prod.yml`)

```mermaid
flowchart LR
    subgraph Clients
        Browser["Web browser"]
        Ext["Chrome extension"]
        TGApp["Telegram app"]
    end

    TGCloud["Telegram servers"]

    subgraph Host["Docker host - laptop demo, port 127.0.0.1:8080"]
        proxy["proxy<br/>Nginx + built React app<br/>64 MB"]
        api["api<br/>FastAPI<br/>512 MB"]
        migrate["migrate<br/>Alembic, runs once"]
        wfast["worker-fast<br/>Celery queue inference.fast<br/>2.5 GB"]
        wvideo["worker-video<br/>Celery queues inference.video, maintenance<br/>1.75 GB"]
        beat["beat<br/>Celery scheduler"]
        bot["telegram-bot<br/>optional profile telegram<br/>128 MB"]
        pg[("postgres 16<br/>analyses, jobs")]
        rd[("redis 7<br/>broker, heartbeats, job state")]
        vup[/"volume uploads"/]
        vmod[/"volume models"/]
    end

    Browser -->|HTTP| proxy
    Ext -->|"HTTP /api/v1"| proxy
    proxy -->|"/api/ proxied"| api

    api --> pg
    api --> rd
    api --> vup
    rd -->|tasks| wfast
    rd -->|tasks| wvideo
    beat -->|"schedules purge"| rd
    wfast --> pg
    wvideo --> pg
    wfast --> vup
    wvideo --> vup
    wfast --> vmod
    wvideo --> vmod
    api --> vmod
    migrate -->|"schema upgrade"| pg

    TGApp --> TGCloud
    TGCloud <-->|"bot API, outbound only"| bot
    bot -->|"internal network /api/v1"| api
```

Notes for the report:
- `api`, `worker-fast`, `worker-video`, `beat` and `migrate` share one backend image. The API and workers start only after `migrate` finishes and Postgres and Redis report healthy.
- The backend and bot containers run read-only with `no-new-privileges`. Only the proxy publishes a port, and only on localhost.
- Nginx hides `/docs`, `/openapi.json` and `/api/v1/metrics` from outside.
