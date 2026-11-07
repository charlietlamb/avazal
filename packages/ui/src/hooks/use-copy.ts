import { copyText } from "@avazal/ui/lib/text/copy-text";
import { notifyError } from "@avazal/ui/lib/notifications/notify";
import { useCallback, useEffect, useRef, useState } from "react";

const COPY_RESET_MS = 1500;

export function useCopy() {
  const [copied, setCopied] = useState(false);
  const timeoutRef = useRef<number | null>(null);

  const clearReset = useCallback(() => {
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current);
    }
  }, []);

  useEffect(() => clearReset, [clearReset]);

  const copy = useCallback(
    (value: string) =>
      copyText(value).then(
        () => {
          setCopied(true);
          clearReset();
          timeoutRef.current = window.setTimeout(
            () => setCopied(false),
            COPY_RESET_MS
          );
        },
        (error: unknown) => {
          setCopied(false);
          console.error("Copy failed", error);
          notifyError({ id: "copy-failed", title: "Couldn't copy" });
        }
      ),
    [clearReset]
  );

  return { copied, copy };
}
