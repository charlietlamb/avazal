import { useCallback, useReducer } from "react";
import {
  IMAGE_LOADING,
  type ImageEvent,
  type ImageLoad,
  type ImagePhase,
  nextImageLoad,
} from "@/chat/image-load";

export interface ImageLoadState {
  readonly image: {
    readonly onError: () => void;
    readonly onLoad: () => void;
    readonly ref: (node: HTMLImageElement | null) => void;
    readonly src: string | undefined;
  };
  readonly imageKey: string;
  readonly phase: ImagePhase;
  readonly retry: () => void;
}

export function useImageLoad(sources: readonly string[]): ImageLoadState {
  const [state, dispatch] = useReducer(
    (current: ImageLoad, event: ImageEvent) =>
      nextImageLoad(current, event, sources.length),
    IMAGE_LOADING
  );
  const ref = useCallback((node: HTMLImageElement | null) => {
    if (node?.complete === true && node.currentSrc !== "") {
      dispatch(node.naturalWidth > 0 ? "loaded" : "failed");
    }
  }, []);
  return {
    image: {
      onError: () => dispatch("failed"),
      onLoad: () => dispatch("loaded"),
      ref,
      src: sources[state.source],
    },
    imageKey: `${state.attempt}:${state.source}`,
    phase: sources.length === 0 ? "failed" : state.phase,
    retry: () => dispatch("retry"),
  };
}
