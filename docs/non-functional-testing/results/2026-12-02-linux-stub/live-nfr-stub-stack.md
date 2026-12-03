# Live NFR check — 2026-12-02T23:02:57+05:30

- Base URL: `http://127.0.0.1:8000`
- Media: {'image': 'synthetic 512x512 noise PNG', 'audio': 'synthetic 10 s 220 Hz sine WAV', 'video': 'synthetic 4 s ffmpeg test pattern'}
- Environment: `{"platform": "Linux-6.18.44-fc-v1098-x86_64-with-glibc2.39", "machine": "x86_64", "python": "3.13.18", "cpu_count": 2}`

## Availability

| Endpoint | HTTP | ms |
| --- | --- | --- |
| `/health` | 200 | 5.8 |
| `/ready` | 200 | 3.5 |
| `/models` | 200 | 2.4 |

Models: image=Organika/sdxl-detector (loaded=True), face=Xicor9/efficientnet-b0-ffpp-c23 (loaded=True), audio=MelodyMachine/Deepfake-audio-detection-V2 (loaded=True), video=Xicor9/efficientnet-b0-ffpp-c23 (loaded=True)

## Response time

| Request | HTTP statuses | n | p50 ms | p95 ms | max ms | server p50 ms | verdicts |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Image | {'200': 10} | 10 | 39.4 | 167.1 | 167.1 | 21.5 | {'likely_fake': 10} |
| Audio | {'200': 10} | 10 | 71.6 | 76.7 | 76.7 | 0.0 | {'likely_real': 10} |

## Video job

```json
{
  "bytes": 66062,
  "final_status": "done",
  "total_s": 1.58,
  "polls": 1,
  "stages_seen": [],
  "server_processing_ms": 117,
  "verdict": "uncertain",
  "error": null
}
```

## Concurrent burst

```json
{
  "concurrency": 4,
  "wall_s": 0.31,
  "statuses": {
    "200": 4
  },
  "latency_ok": {
    "n": 4,
    "p50_ms": 248.3,
    "p95_ms": 304.5,
    "max_ms": 304.5,
    "mean_ms": 249.6
  }
}
```

## Soak

```json
{
  "minutes": 2.0,
  "ok": 30,
  "failures": {},
  "first_quarter": {
    "n": 7,
    "p50_ms": 46.3,
    "p95_ms": 59.8,
    "max_ms": 59.8,
    "mean_ms": 47.0
  },
  "last_quarter": {
    "n": 7,
    "p50_ms": 44.2,
    "p95_ms": 56.0,
    "max_ms": 56.0,
    "mean_ms": 45.1
  }
}
```

## Resources (local processes)

```json
{
  "peak_rss_mb": {
    "redis": 8.0,
    "worker": 115.4,
    "api": 136.9
  },
  "peak_cpu_percent": {
    "redis": 4.0,
    "worker": 67.1,
    "api": 41.5
  },
  "note": null
}
```

> Latency and resource figures are for this machine and these files only. Verdicts on synthetic media carry no accuracy meaning.
