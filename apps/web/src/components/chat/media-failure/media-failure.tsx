import { MediaFailureAction } from "@/components/chat/media-failure/media-failure-action";
import { MediaFailureIcon } from "@/components/chat/media-failure/media-failure-icon";
import { MediaFailureNote } from "@/components/chat/media-failure/media-failure-note";
import { MediaFailureRoot } from "@/components/chat/media-failure/media-failure-root";
import { MediaFailureTitle } from "@/components/chat/media-failure/media-failure-title";

export const MediaFailure = Object.assign(MediaFailureRoot, {
  Action: MediaFailureAction,
  Icon: MediaFailureIcon,
  Note: MediaFailureNote,
  Title: MediaFailureTitle,
});
