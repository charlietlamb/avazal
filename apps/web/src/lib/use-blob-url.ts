import { useEffect, useState } from "react";

/* Object URLs hold the blob in memory until revoked, so each one lives exactly as long as its consumer. */
export function useBlobUrl(blob: Blob) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}
