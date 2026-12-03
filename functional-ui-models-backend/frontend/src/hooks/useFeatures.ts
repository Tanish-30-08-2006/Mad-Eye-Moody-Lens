import { useEffect, useState } from "react";
import { type Features, getFeatures } from "../api/client";

/**
 * GET /api/v1/features (API 1.4): what this server allows, e.g. analysing links.
 * Null while loading, or on an older server without the endpoint: then nothing optional is offered.
 */
export function useFeatures(): Features | null {
  const [features, setFeatures] = useState<Features | null>(null);
  useEffect(() => {
    let alive = true;
    getFeatures()
      .then((f) => alive && setFeatures(f))
      .catch(() => alive && setFeatures(null));
    return () => {
      alive = false;
    };
  }, []);
  return features;
}
