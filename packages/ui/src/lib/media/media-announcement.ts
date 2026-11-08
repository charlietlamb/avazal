import type { MediaSnapshot } from "@avazal/ui/lib/media/media-store";
import { mediaClock } from "@avazal/ui/lib/media/media-time";

type Moment = Pick<
  MediaSnapshot,
  "currentTime" | "muted" | "paused" | "rate" | "seeking" | "started"
>;

export const announcement = (previous: Moment, next: Moment): string | null => {
  if (previous.paused !== next.paused && (next.started || !next.paused)) {
    return next.paused ? "Paused" : "Playing";
  }
  if (previous.muted !== next.muted) {
    return next.muted ? "Muted" : "Unmuted";
  }
  if (previous.rate !== next.rate) {
    return `Speed ${next.rate}×`;
  }
  if (previous.seeking && !next.seeking) {
    return `Seeked to ${mediaClock(next.currentTime)}`;
  }
  return null;
};
