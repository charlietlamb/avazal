import type {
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
import { withoutAppUnfurlLinks } from "@/chat/messages/app-unfurl-content";
import {
  sharedFileIds,
  sharedMessageContent,
} from "@/chat/messages/shared-message-content";
import { taskPreviewsOf } from "@/chat/surfaces/task-preview";
import { AudioFiles } from "@/components/chat/audio/audio-files";
import { FileChips } from "@/components/chat/files/file-chips";
import {
  MessageAttachments,
  messageAttachmentRuns,
} from "@/components/chat/files/message-attachments";
import { SnippetFile } from "@/components/chat/files/snippet-file";
import { LinkScreenshots } from "@/components/chat/media/link-screenshots";
import { EditedMark } from "@/components/chat/message/edited-mark";
import { MessageImages } from "@/components/chat/message/message-images";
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

const messageContent = (message: ChatMessage) =>
  withoutAppUnfurlLinks(sharedMessageContent(message), message.attachments);

const showsContent = (
  message: ChatMessage,
  content = messageContent(message)
) =>
  content.blocks.length > 0 &&
  !(hasAppBlocks(message) && coversText(appBlocksOf(message)));

export const editedInHeader = (message: ChatMessage) =>
  message.editedAt !== null && !showsContent(message);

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
  const original = sharedMessageContent(message);
  const content = withoutAppUnfurlLinks(original, message.attachments);
  const showContent = showsContent(message, content);
  const me = message.kind === "me";
  const actor = speakerOf(message.author, members).name;
  const attachments = shownAttachments(message.attachments);
  const shared = sharedFileIds(attachments);
  const runs = messageAttachmentRuns(attachments);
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
      {showsContent(message, original) ? (
        <>
          <LinkScreenshots attachments={attachments} content={original} />
          <ViewableCards attachments={attachments} content={original} />
        </>
      ) : null}
      <MessageImages files={own.files} message={message} runs={runs}>
        <MessageMedia message={own} />
        <AudioFiles files={own.files.filter(isAudioFile)} />
        {own.files.filter(isSnippetFile).map((file) => (
          <SnippetFile file={file} key={file.id} />
        ))}
        <FileChips files={own.files.filter(isChipFile)} />
        <MessageAttachments message={message} runs={runs} />
      </MessageImages>
      {message.reactions.length === 0 ? null : (
        <ReactionPills reactions={message.reactions} />
      )}
    </>
  );
}
