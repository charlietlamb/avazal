export type ImagePhase = "loading" | "loaded" | "failed";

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
      return state.source + 1 < sources
        ? { ...state, phase: "loading", source: state.source + 1 }
        : { ...state, phase: "failed" };
    default:
      return { attempt: state.attempt + 1, phase: "loading", source: 0 };
  }
};
