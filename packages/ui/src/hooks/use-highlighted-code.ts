import {
  type CodeLines,
  highlightCode,
  loadedHighlighter,
  plainLines,
  subscribeHighlighter,
} from "@avazal/ui/lib/text/code-highlight";
import { useMemo, useSyncExternalStore } from "react";

const serverHighlighter = () => null;

export function useHighlightedCode(
  code: string,
  language: string | null
): CodeLines {
  const highlighter = useSyncExternalStore(
    subscribeHighlighter,
    loadedHighlighter,
    serverHighlighter
  );
  return useMemo(
    () =>
      highlighter === null
        ? plainLines(code)
        : highlightCode(highlighter, code, language),
    [highlighter, code, language]
  );
}
