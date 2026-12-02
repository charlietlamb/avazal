import { showFailureToast } from "@avazal/ui/components/toast/show-failure-toast";
import { copyText } from "@avazal/ui/lib/text/copy-text";
import { useCallback, useEffect, useRef, useState } from "react";

const COPY_RESET_MS = 1500;

export function useCopy(value?: string) {
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const requestRef = useRef(0);
  const timeoutRef = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      requestRef.current += 1;
      window.clearTimeout(timeoutRef.current);
    },
    []
  );

  const copy = useCallback(async (text: string) => {
    const request = ++requestRef.current;
    try {
      await copyText(text);
    } catch (error) {
      if (request === requestRef.current) {
        setCopiedValue(null);
        console.error("Copy failed", error);
        showFailureToast({ id: "copy-failed", title: "Couldn't copy" });
      }
      return;
    }

    if (request === requestRef.current) {
      window.clearTimeout(timeoutRef.current);
      setCopiedValue(text);
      timeoutRef.current = window.setTimeout(
        () => setCopiedValue(null),
        COPY_RESET_MS
      );
    }
  }, []);

  return {
    copied: copiedValue !== null && (value === undefined || value === copiedValue),
    copy,
  };
}
