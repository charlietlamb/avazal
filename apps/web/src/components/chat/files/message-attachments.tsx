import type {
  Attachment,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { claudeUnfurl } from "@/chat/app-content/claude-unfurl";
import { APP_CONTENT } from "@/chat/app-content/decoders";
import { attachmentRuns } from "@/chat/messages/attachment-runs";
import { sharedMessageUrl } from "@/chat/messages/shared-message-content";
import { AppCard } from "@/components/chat/blocks/app-card";
import { BlocksColumn } from "@/components/chat/blocks/blocks-column";
import { FramedBlocks } from "@/components/chat/blocks/framed-blocks";
import { ClaudeUnfurlCard } from "@/components/chat/blocks/layout/claude-unfurl-card";
import { UnfurlList } from "@/components/chat/blocks/unfurl-list";
import { ChatAttachment } from "@/components/chat/files/chat-attachment";

export const messageAttachmentRuns = (attachments: readonly Attachment[]) =>
  attachmentRuns(attachments).map((run) => {
    if (run._tag === "Unfurls") {
      return run;
    }
    const { attachment, key } = run;
    return attachment._tag === "ProviderBlocks"
      ? {
          _tag: "AppBlocks" as const,
          key,
          provider: attachment.provider,
          frame: attachment.frame ?? null,
          blocks: APP_CONTENT[attachment.provider](attachment.payload),
        }
      : { _tag: "Card" as const, attachment, key };
  });

export function MessageAttachments({
  runs,
  message,
}: {
  readonly runs: ReturnType<typeof messageAttachmentRuns>;
  readonly message: ChatMessage;
}) {
  return runs.map((run) => {
    switch (run._tag) {
      case "Unfurls":
        return <UnfurlList key={run.key} unfurls={run.unfurls} />;
      case "AppBlocks": {
        if (run.provider === "slack" && run.frame !== null) {
          const unfurl = claudeUnfurl(run.blocks);
          if (unfurl !== null) {
            return (
              <FramedBlocks frame={run.frame} key={run.key}>
                <BlocksColumn>
                  <ClaudeUnfurlCard unfurl={unfurl} />
                </BlocksColumn>
              </FramedBlocks>
            );
          }
        }
        return <AppCard blocks={run.blocks} frame={run.frame} key={run.key} />;
      }
      default:
        return (
          <ChatAttachment
            attachment={run.attachment}
            key={run.key}
            message={message}
            sourceUrl={sharedMessageUrl(message, run.attachment)}
          />
        );
    }
  });
}
