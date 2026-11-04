import type { VideoFailure } from "@/chat/video-failure";
import { useFailureReport } from "@/components/chat/video/use-failure-report";
import { useOnePlaying } from "@/components/chat/video/use-one-playing";
import { usePauseOffscreen } from "@/components/chat/video/use-pause-offscreen";
import { useRememberedPreferences } from "@/components/chat/video/use-remembered-preferences";
import { useResumeAt } from "@/components/chat/video/use-resume-at";

export function VideoBehaviour({
  onFailure,
  resumeAt,
  src,
}: {
  readonly onFailure: (failure: VideoFailure, at: number) => void;
  readonly resumeAt: number;
  readonly src: string;
}) {
  useRememberedPreferences();
  useOnePlaying();
  usePauseOffscreen();
  useResumeAt(resumeAt);
  useFailureReport(src, onFailure);
  return null;
}
