import { mediaClock } from "@avazal/ui/lib/media/media-time";

export const durationLabel = (durationMs: number | null | undefined) =>
  durationMs === null || durationMs === undefined
    ? null
    : mediaClock(Math.round(durationMs / 1000));
