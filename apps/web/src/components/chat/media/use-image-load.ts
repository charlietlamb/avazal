import { type CSSProperties, useCallback, useEffect, useReducer } from "react";
import {
  attemptSource,
  IMAGE_LOADING,
  type ImageEvent,
  type ImageLoad,
  type ImagePhase,
  nextImageLoad,
  retryDelay,
} from "@/chat/media/image-load";

export interface ImageLoadState {
  readonly image: {
    readonly onError: () => void;
    readonly onLoad: () => void;
    readonly ref: (node: HTMLImageElement | null) => void;
    readonly src: string | undefined;
    readonly style: CSSProperties | undefined;
  };
  readonly imageKey: string;
  readonly phase: "loading" | "loaded" | "failed";
  readonly retry: () => void;
}

const shownPhase = (phase: ImagePhase) =>
  phase === "retrying" ? "loading" : phase;

const HIDDEN: CSSProperties = { visibility: "hidden" };

/* Keeps checking a failed image in the background, so it returns on its own once the file serves again. */
const watchForRecovery = (
  source: string,
  attempt: number,
  recovered: () => void
) => {
  let probes = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let probe: HTMLImageElement | undefined;
  const schedule = () => {
    timer = setTimeout(
      () => {
        probe = new Image();
        probe.onload = recovered;
        probe.onerror = () => {
          probes += 1;
          schedule();
        };
        probe.src = `${attemptSource(source, attempt + 1)}&probe=${probes}`;
      },
      retryDelay(attempt + probes)
    );
  };
  schedule();
  return () => {
    clearTimeout(timer);
    if (probe !== undefined) {
      probe.onload = null;
      probe.onerror = null;
    }
  };
};

export function useImageLoad(sources: readonly string[]): ImageLoadState {
  const [state, dispatch] = useReducer(
    (current: ImageLoad, event: ImageEvent) =>
      nextImageLoad(current, event, sources.length),
    IMAGE_LOADING
  );
  const first = sources[0];
  const { attempt, phase } = state;
  useEffect(() => {
    if (phase === "retrying") {
      const timer = setTimeout(() => dispatch("retry"), retryDelay(attempt));
      return () => clearTimeout(timer);
    }
    if (phase === "failed" && first?.startsWith("/") === true) {
      return watchForRecovery(first, attempt, () => dispatch("retry"));
    }
  }, [attempt, first, phase]);
  const ref = useCallback((node: HTMLImageElement | null) => {
    if (node?.complete === true && node.currentSrc !== "") {
      dispatch(node.naturalWidth > 0 ? "loaded" : "failed");
    }
  }, []);
  const source = sources[state.source];
  return {
    image: {
      onError: () => dispatch("failed"),
      onLoad: () => dispatch("loaded"),
      ref,
      src: source === undefined ? undefined : attemptSource(source, attempt),
      style: phase === "retrying" ? HIDDEN : undefined,
    },
    imageKey: `${state.attempt}:${state.source}`,
    phase: sources.length === 0 ? "failed" : shownPhase(phase),
    retry: () => dispatch("retry"),
  };
}
