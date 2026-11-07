import { useState } from "react";
import type { VideoFailure } from "@/chat/media/video/video-failure";

export type VideoPhase =
  | { readonly kind: "poster" }
  | {
      readonly kind: "player";
      readonly attempt: number;
      readonly expanded: boolean;
      readonly resumeAt: number;
    }
  | {
      readonly kind: "failed";
      readonly attempt: number;
      readonly failure: VideoFailure;
      readonly resumeAt: number;
    };

export function useVideoPhase() {
  const [phase, setPhase] = useState<VideoPhase>({ kind: "poster" });
  const attemptOf = (current: VideoPhase) =>
    current.kind === "poster" ? 0 : current.attempt;
  return {
    phase,
    play: () =>
      setPhase({ kind: "player", attempt: 0, expanded: false, resumeAt: 0 }),
    expand: (expanded: boolean) =>
      setPhase((current) =>
        current.kind === "player" ? { ...current, expanded } : current
      ),
    fail: (failure: VideoFailure, at: number) =>
      setPhase((current) => ({
        kind: "failed",
        attempt: attemptOf(current),
        failure,
        resumeAt: at,
      })),
    retry: () =>
      setPhase((current) => ({
        kind: "player",
        attempt: attemptOf(current) + 1,
        expanded: false,
        resumeAt: current.kind === "failed" ? current.resumeAt : 0,
      })),
  };
}
