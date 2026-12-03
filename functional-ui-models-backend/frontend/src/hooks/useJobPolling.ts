import { useEffect, useState } from "react";
import { getJob, jobEventsUrl, JobStatus } from "../api/client";

const FINAL = new Set(["done", "failed"]);

/**
 * Follows a video job until it is done or failed.
 *
 * Sprint 3 (E1): listens to GET /api/v1/jobs/{id}/events (Server-Sent Events) first, so
 * progress arrives as it happens instead of every 1.5 s. Polling GET /jobs/{id} remains
 * the contract and the fallback: any stream error (the server's stream cap answers 503,
 * a 429, a proxy that strips streaming, or the server closing a long stream) switches
 * to polling, which also reports a 404 or the final state correctly.
 */
export function useJobPolling(jobId: string | null, intervalMs = 1500) {
  const [job, setJob] = useState<JobStatus | null>(null);

  useEffect(() => {
    setJob(null);
    if (!jobId) return;
    let cancelled = false;
    let timer: number | undefined;
    let source: EventSource | null = null;

    const tick = async () => {
      try {
        const j = await getJob(jobId);
        if (cancelled) return;
        setJob(j);
        if (!FINAL.has(j.status)) {
          timer = window.setTimeout(tick, intervalMs);
        }
      } catch (e) {
        if (!cancelled) {
          setJob({
            job_id: jobId,
            status: "failed",
            progress: 0,
            error: e instanceof Error ? e.message : String(e),
          });
        }
      }
    };

    const poll = () => {
      if (!cancelled) timer = window.setTimeout(tick, 0);
    };

    if (typeof EventSource === "undefined") {
      poll();
    } else {
      let finished = false;
      source = new EventSource(jobEventsUrl(jobId));
      const onEvent = (e: MessageEvent<string>) => {
        if (cancelled) return;
        try {
          const j = JSON.parse(e.data) as JobStatus;
          setJob(j);
          if (FINAL.has(j.status)) {
            finished = true;
            source?.close();
          }
        } catch {
          // A malformed frame: ignore it; the next event or the polling fallback corrects the view.
        }
      };
      source.addEventListener("progress", onEvent as EventListener);
      source.addEventListener("done", onEvent as EventListener);
      source.addEventListener("failed", onEvent as EventListener);
      source.onerror = () => {
        source?.close();
        source = null;
        if (!finished) poll();
      };
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      source?.close();
    };
  }, [jobId, intervalMs]);

  return job?.job_id === jobId ? job : null;
}
