export type ImagePhase = "loading" | "retrying" | "loaded" | "failed";

export type ImageEvent = "loaded" | "failed" | "retry";

export interface ImageLoad {
  readonly attempt: number;
  readonly phase: ImagePhase;
  readonly source: number;
}

export const IMAGE_LOADING: ImageLoad = {
  attempt: 0,
  phase: "loading",
  source: 0,
};

export const QUIET_ATTEMPTS = 3;

const RETRY_DELAYS_MS = [400, 1200, 3000, 8000, 15_000, 30_000] as const;

export const retryDelay = (attempt: number) =>
  RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)] ?? 30_000;

export const nextImageLoad = (
  state: ImageLoad,
  event: ImageEvent,
  sources: number
): ImageLoad => {
  switch (event) {
    case "loaded":
      return state.phase === "loading" ? { ...state, phase: "loaded" } : state;
    case "failed":
      if (state.phase !== "loading") {
        return state;
      }
      if (state.source + 1 < sources) {
        return { ...state, source: state.source + 1 };
      }
      return {
        ...state,
        phase: state.attempt + 1 < QUIET_ATTEMPTS ? "retrying" : "failed",
      };
    default:
      return state.phase === "loaded"
        ? state
        : { attempt: state.attempt + 1, phase: "loading", source: 0 };
  }
};

/* Our own file routes ignore the extra parameter; it only keeps a retry from reusing the failed request. */
export const attemptSource = (source: string, attempt: number) => {
  if (attempt === 0 || !source.startsWith("/")) {
    return source;
  }
  return `${source}${source.includes("?") ? "&" : "?"}retry=${attempt}`;
};
