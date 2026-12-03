import { useEffect, useState } from "react";

/**
 * An object URL for the user's local file, valid for as long as the component shows it.
 *
 * Created and revoked in the SAME effect. (Round 5 bug: the viewers created it in useMemo and
 * revoked it in an effect cleanup; React StrictMode runs effects twice in development, so the
 * cleanup revoked the URL the <audio>/<video> element was still using, and useMemo never made a
 * new one. It only worked when the browser had already started fetching.)
 */
export function useObjectUrl(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url;
}
