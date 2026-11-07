import { useVideoPlayer } from "@avazal/ui/lib/media/video-player-context";
import type { VideoFailure } from "@/chat/media/video/video-failure";
import { useFailureReport } from "@/components/chat/video/playback/use-failure-report";
import { useOnePlaying } from "@/components/chat/video/playback/use-one-playing";
import { usePauseOffscreen } from "@/components/chat/video/playback/use-pause-offscreen";
import { useRememberedPreferences } from "@/components/chat/video/playback/use-remembered-preferences";
import { useResumeAt } from "@/components/chat/video/playback/use-resume-at";

export function VideoBehaviour({
  onFailure,
  resumeAt,
  src,
}: {
  readonly onFailure: (failure: VideoFailure, at: number) => void;
  readonly resumeAt: number;
  readonly src: string;
}) {
  const { actions, meta } = useVideoPlayer();
  useRememberedPreferences();
  useOnePlaying(meta.store, actions.pause);
  usePauseOffscreen();
  useResumeAt(resumeAt);
  useFailureReport(src, onFailure);
  return null;
}
