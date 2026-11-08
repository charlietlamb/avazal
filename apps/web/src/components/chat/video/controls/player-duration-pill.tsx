import { useMedia } from "@avazal/ui/lib/media/video-player-context";
import { VideoDurationPill } from "@/components/chat/video/controls/video-duration-pill";

export function PlayerDurationPill({
  durationMs,
}: {
  readonly durationMs: number | null | undefined;
}) {
  const started = useMedia((media) => media.started);
  const duration = useMedia((media) => media.duration);
  if (started) {
    return null;
  }
  return (
    <VideoDurationPill
      durationMs={duration > 0 ? Math.round(duration * 1000) : durationMs}
    />
  );
}
