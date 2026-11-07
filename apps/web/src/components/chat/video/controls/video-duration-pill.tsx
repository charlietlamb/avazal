import { durationLabel } from "@/chat/media/video/video-duration";
import { VIDEO_PILL } from "@/components/chat/video/controls/video-styles";

export function VideoDurationPill({
  durationMs,
}: {
  readonly durationMs: number | null | undefined;
}) {
  const label = durationLabel(durationMs);
  if (label === null) {
    return null;
  }
  return (
    <span className={VIDEO_PILL} data-video-duration="">
      {label}
    </span>
  );
}
