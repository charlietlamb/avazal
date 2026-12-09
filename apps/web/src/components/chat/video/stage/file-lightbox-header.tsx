import type {
  ChatFile,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { formatSize } from "@avazal/schema/mail/content/attachment";
import { Lightbox } from "@avazal/ui/components/lightbox/lightbox";
import { MEDIA_GLYPH } from "@avazal/ui/lib/media/video-player-styles";
import { ArrowSquareOutIcon, ChatCircleIcon } from "@phosphor-icons/react";
import { speakerOf } from "@/chat/directory/chat-directory";
import { downloadHref } from "@/chat/media/download-href";
import { fileDay, fileTitle } from "@/chat/media/file-kinds";
import { fileLinkAttributes } from "@/chat/media/file-links";
import { DownloadIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useMessageActions } from "@/components/chat/message/message-actions-context";
import {
  useChatDirectory,
  useServiceLabel,
} from "@/components/chat/shell/chat-context";
import { useFileHref } from "@/components/chat/surfaces/file-image";

export function FileLightboxHeader({
  file,
  index,
  message,
  onClose,
  total,
}: {
  readonly file: ChatFile;
  readonly index: number;
  readonly message: ChatMessage | null;
  readonly onClose: () => void;
  readonly total: number;
}) {
  const { members, now } = useChatDirectory();
  const messageActions = useMessageActions();
  const fileHref = useFileHref();
  const service = useServiceLabel();
  const href = fileHref(file, "full");
  const title = fileTitle(file);
  const speaker = message === null ? null : speakerOf(message.author, members);
  const meta = [
    speaker === null ? null : title,
    message === null ? null : fileDay(message.sentAt, now),
    file.size === null ? null : formatSize(file.size),
  ].filter((part) => part !== null);
  return (
    <>
      <Lightbox.Title
        leading={
          speaker === null ? null : (
            <ChatAvatar size="message" speaker={speaker} />
          )
        }
        meta={meta.join(" · ")}
      >
        {speaker?.name ?? title}
      </Lightbox.Title>
      <Lightbox.Count index={index} total={total} />
      {message === null ? null : (
        <Lightbox.Action
          data-file-lightbox-action=""
          label="Go to message"
          onClick={onClose}
          render={
            <ChatLink
              to={{
                kind: "conversation",
                conversationId: message.conversationId,
                threadId: message.thread?.rootId ?? null,
                messageId: message.id,
              }}
            />
          }
        >
          <ChatCircleIcon aria-hidden="true" className={MEDIA_GLYPH} />
        </Lightbox.Action>
      )}
      {href === null ? null : (
        <Lightbox.Action
          data-file-lightbox-action=""
          label={`Download ${title}`}
          render={
            <a
              href={downloadHref(href)}
              {...fileLinkAttributes("download", file.name)}
            />
          }
        >
          <DownloadIcon className={MEDIA_GLYPH} />
        </Lightbox.Action>
      )}
      {message === null ||
      messageActions === null ||
      service === null ? null : (
        <Lightbox.Action
          data-file-lightbox-action=""
          label={`Open in ${service}`}
          onClick={() => messageActions.actions.openInProvider(message)}
        >
          <ArrowSquareOutIcon className={MEDIA_GLYPH} />
        </Lightbox.Action>
      )}
    </>
  );
}
