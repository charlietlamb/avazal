import { copyText } from "@avazal/ui/lib/text/copy-text";
import { showFailureToast } from "@avazal/ui/components/toast/show-failure-toast";
import { useCallback, useEffect, useRef, useState } from "react";

const COPY_RESET_MS = 1500;

export function useCopy(value?: string) {
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const timeoutRef = useRef<number | null>(null);

  const clearReset = useCallback(() => {
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current);
    }
  }, []);

  useEffect(() => clearReset, [clearReset]);

  const copy = useCallback(
    (text: string) =>
      copyText(text).then(
        () => {
          setCopiedValue(text);
          clearReset();
          timeoutRef.current = window.setTimeout(
            () => setCopiedValue(null),
            COPY_RESET_MS
          );
        },
        (error: unknown) => {
          setCopiedValue(null);
          console.error("Copy failed", error);
          showFailureToast({ id: "copy-failed", title: "Couldn't copy" });
        }
      ),
    [clearReset]
  );

  return {
    copied: copiedValue !== null && (value === undefined || value === copiedValue),
    copy,
  };
}
