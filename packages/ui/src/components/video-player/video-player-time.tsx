import { mediaClock } from "@avazal/ui/lib/media/media-time";
import { useMedia } from "@avazal/ui/lib/media/video-player-context";

export function VideoPlayerTime() {
  const second = useMedia((media) => Math.floor(media.currentTime));
  const duration = useMedia((media) => media.duration);
  return (
    <span className="shrink-0 whitespace-nowrap pl-1 font-medium text-media-ink text-xs tabular-nums">
      {mediaClock(second)}
      <span className="@max-[240px]/player:hidden">
        {" / "}
        {mediaClock(duration)}
      </span>
    </span>
  );
}
