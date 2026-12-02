import type {
  ChatFile,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { formatSize } from "@avazal/schema/mail/content/attachment";
import { Lightbox } from "@avazal/ui/components/lightbox/lightbox";
import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { MEDIA_GLYPH } from "@avazal/ui/lib/media/video-player-styles";
import { ArrowSquareOutIcon, ChatCircleIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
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
import { handledElsewhere } from "@/lib/input/owns-its-keys";

const STEP_KEYS: Readonly<Record<string, -1 | 1>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
};

const insidePlayer = (event: KeyboardEvent) =>
  event.target instanceof Element &&
  event.target.closest("[data-video-player]") !== null;

export function MediaLightbox({
  children,
  files,
  index,
  message,
  onClose,
  onIndex,
  open,
}: {
  readonly children: ReactNode;
  readonly files: readonly ChatFile[];
  readonly index: number;
  readonly message: ChatMessage | null;
  readonly onClose: () => void;
  readonly onIndex: (index: number) => void;
  readonly open: boolean;
}) {
  const { members, now } = useChatDirectory();
  const messageActions = useMessageActions();
  const fileHref = useFileHref();
  const service = useServiceLabel();
  const file = files[index];
  const stepTo = (delta: -1 | 1) => {
    const next = index + delta;
    return next >= 0 && next < files.length ? () => onIndex(next) : null;
  };
  useKeymap(
    (event) => {
      const delta = STEP_KEYS[event.key];
      const step = delta === undefined ? null : stepTo(delta);
      step?.();
      return step !== null;
    },
    {
      capture: true,
      enabled: open && files.length > 1,
      ignore: (event) => handledElsewhere(event) || insidePlayer(event),
    }
  );
  if (file === undefined) {
    return null;
  }
  const href = fileHref(file, "full");
  const title = fileTitle(file);
  const speaker = message === null ? null : speakerOf(message.author, members);
  const meta = [
    speaker === null ? null : title,
    message === null ? null : fileDay(message.sentAt, now),
    file.size === null ? null : formatSize(file.size),
  ].filter((part) => part !== null);
  return (
    <Lightbox label={title} onClose={onClose} open={open}>
      <Lightbox.Header>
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
        <Lightbox.Count index={index} total={files.length} />
        {message === null ? null : (
          <Lightbox.Action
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
            label={`Open in ${service}`}
            onClick={() => messageActions.actions.openInProvider(message)}
          >
            <ArrowSquareOutIcon className={MEDIA_GLYPH} />
          </Lightbox.Action>
        )}
        <Lightbox.Close />
      </Lightbox.Header>
      <Lightbox.Stage onDismiss={onClose}>
        <Lightbox.Step direction="previous" onStep={stepTo(-1)} />
        {children}
        <Lightbox.Step direction="next" onStep={stepTo(1)} />
      </Lightbox.Stage>
    </Lightbox>
  );
}
