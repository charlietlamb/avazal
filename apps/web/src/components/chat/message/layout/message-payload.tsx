import type {
  Attachment,
  ChatFile,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { cn } from "@avazal/ui/lib/utils";
import { coversText } from "@/chat/app-content/app-content";
import { appBlocksOf } from "@/chat/app-content/decoders";
import { speakerOf } from "@/chat/directory/chat-directory";
import { isAudioFile } from "@/chat/media/file-kinds";
import { shownAttachments } from "@/chat/media/links/link-unfurls";
import {
  sharedFileIds,
  sharedMessageContent,
  sharedMessageUrl,
} from "@/chat/messages/shared-message-content";
import { taskPreviewsOf } from "@/chat/surfaces/task-preview";
import { AudioFiles } from "@/components/chat/audio/audio-files";
import { ChatAttachment } from "@/components/chat/files/chat-attachment";
import { FileChips } from "@/components/chat/files/file-chips";
import { SnippetFile } from "@/components/chat/files/snippet-file";
import { LinkScreenshots } from "@/components/chat/media/link-screenshots";
import { EditedMark } from "@/components/chat/message/edited-mark";
import {
  isMediaFile,
  MessageMedia,
} from "@/components/chat/message/message-media";
import { ReactionPills } from "@/components/chat/reactions/reaction-pills";
import { LinkTasks } from "@/components/chat/rich/links/link-tasks";
import {
  LinkTitles,
  linkTitlesOf,
} from "@/components/chat/rich/links/link-titles";
import { RichTextView } from "@/components/chat/rich-text";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { CardedLinks, ViewableCards } from "@/viewables/viewable-card";

const RESTRICTED: Record<"plan" | "ekm", string> = {
  plan: "Hidden by the workspace's plan.",
  ekm: "Hidden by the workspace's key management.",
};

const hasAppBlocks = (message: ChatMessage) =>
  message.attachments.some(
    (attachment) =>
      attachment._tag === "ProviderBlocks" &&
      (attachment.frame ?? null) === null
  );

const isSnippetFile = (file: ChatFile) =>
  !isMediaFile(file) && file.mode === "snippet";

const isChipFile = (file: ChatFile) =>
  !(isMediaFile(file) || isSnippetFile(file) || isAudioFile(file));

const showsContent = (message: ChatMessage) =>
  sharedMessageContent(message).blocks.length > 0 &&
  !(hasAppBlocks(message) && coversText(appBlocksOf(message)));

export const editedInHeader = (message: ChatMessage) =>
  message.editedAt !== null && !showsContent(message);

const attachmentIdentity = (attachment: Attachment): string | null => {
  switch (attachment._tag) {
    case "Unfurl":
      return attachment.url;
    case "TaskPreview":
      return `${attachment.sourceId}:${attachment.task.id}`;
    case "MessageShare":
      return `${attachment.conversationExternalId}:${attachment.messageId}`;
    case "WorkObject":
      return attachment.url;
    case "Card":
      return (
        attachment.titleUrl ??
        attachment.imageUrl ??
        attachment.thumbUrl ??
        attachment.title
      );
    default:
      return attachment.provider;
  }
};

const keyedAttachments = (attachments: readonly Attachment[]) => {
  if (attachments.length === 0) {
    return [];
  }
  const occurrences = new Map<string, number>();
  return attachments.map((attachment) => {
    const identity = JSON.stringify([
      attachment._tag,
      attachmentIdentity(attachment),
    ]);
    const occurrence = occurrences.get(identity) ?? 0;
    occurrences.set(identity, occurrence + 1);
    return { attachment, key: `${identity}:${occurrence}` };
  });
};

const withActor = (content: RichText, name: string): RichText => {
  const [first, ...rest] = content.blocks;
  return first?._tag === "Section"
    ? {
        blocks: [
          {
            ...first,
            inlines: [{ _tag: "Text", text: `${name} ` }, ...first.inlines],
          },
          ...rest,
        ],
      }
    : content;
};

export type MessageTone = "default" | "quiet";

export function MessagePayload({
  message,
  tone,
}: {
  readonly message: ChatMessage;
  readonly tone: MessageTone;
}) {
  const { members } = useChatDirectory();
  if (message.restricted !== null) {
    return (
      <p className="text-ink-subtle text-message italic">
        {RESTRICTED[message.restricted]}
      </p>
    );
  }
  const showContent = showsContent(message);
  const content = sharedMessageContent(message);
  const me = message.kind === "me";
  const actor = speakerOf(message.author, members).name;
  const attachments = shownAttachments(message.attachments);
  const shared = sharedFileIds(attachments);
  const own = {
    ...message,
    files: message.files.filter((file) => !shared.has(file.id)),
  };
  return (
    <>
      {showContent ? (
        <div className="flex items-baseline gap-1.5">
          <LinkTitles value={linkTitlesOf(attachments)}>
            <LinkTasks
              value={{
                conversation: message.conversationId,
                previews: taskPreviewsOf(attachments),
              }}
            >
              <CardedLinks>
                <RichTextView
                  className={cn(
                    tone === "quiet" && "text-ink-secondary",
                    me && "text-ink-secondary italic"
                  )}
                  content={me ? withActor(content, actor) : content}
                />
              </CardedLinks>
            </LinkTasks>
          </LinkTitles>
          {message.editedAt === null ? null : (
            <EditedMark at={message.editedAt} />
          )}
        </div>
      ) : null}
      {showContent ? (
        <>
          <LinkScreenshots attachments={attachments} content={content} />
          <ViewableCards attachments={attachments} content={content} />
        </>
      ) : null}
      <MessageMedia message={own} />
      <AudioFiles files={own.files.filter(isAudioFile)} />
      {own.files.filter(isSnippetFile).map((file) => (
        <SnippetFile file={file} key={file.id} />
      ))}
      <FileChips files={own.files.filter(isChipFile)} />
      {keyedAttachments(attachments).map(({ attachment, key }) => (
        <ChatAttachment
          attachment={attachment}
          key={key}
          message={message}
          sourceUrl={sharedMessageUrl(message, attachment)}
        />
      ))}
      {message.reactions.length === 0 ? null : (
        <ReactionPills reactions={message.reactions} />
      )}
    </>
  );
}
