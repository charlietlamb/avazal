import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { VideoCameraSlashIcon } from "@phosphor-icons/react";
import { downloadHref } from "@/chat/media/download-href";
import { fileTitle } from "@/chat/media/file-kinds";
import { fileLinkAttributes } from "@/chat/media/file-links";
import type { VideoFailure } from "@/chat/media/video/video-failure";
import { MediaFailure } from "@/components/chat/media-failure/media-failure";

const GONE_NOTE = "This file has expired, or you don't have access to it.";

export function VideoFailureBlock({
  failure,
  file,
  href,
  onRetry,
}: {
  readonly failure: VideoFailure;
  readonly file: ChatFile;
  readonly href: string | null;
  readonly onRetry?: () => void;
}) {
  const name = fileTitle(file);
  const copy = {
    error: ["Couldn't play this video", "Slack didn't answer in time."],
    format: ["This format can't play here", `Download ${name} to watch it.`],
    deleted: ["Video unavailable", `${name} was deleted in Slack.`],
    unavailable: ["Video unavailable", GONE_NOTE],
  } as const;
  const [title, note] = copy[failure];
  return (
    <MediaFailure data-video-failure={failure} role="status">
      <MediaFailure.Icon icon={VideoCameraSlashIcon} />
      <MediaFailure.Title>{title}</MediaFailure.Title>
      <MediaFailure.Note>{note}</MediaFailure.Note>
      {failure === "error" && onRetry !== undefined ? (
        <MediaFailure.Action onClick={onRetry}>Try again</MediaFailure.Action>
      ) : null}
      {failure === "format" && href !== null ? (
        <MediaFailure.Action
          nativeButton={false}
          render={
            <a
              href={downloadHref(href)}
              {...fileLinkAttributes("download", file.name)}
            />
          }
        >
          Download
        </MediaFailure.Action>
      ) : null}
    </MediaFailure>
  );
}
