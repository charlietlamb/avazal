import type { Conversation } from "@avazal/schema/chat/chat";
import {
  isBlankRichText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import type { DraftKey, SavedSource } from "@avazal/schema/chat/messages/saved";
import {
  type DesktopCaller,
  runSlackAction,
} from "@/chat/channels/slack-action";

export interface SlackDraftSession {
  readonly call: DesktopCaller;
  readonly workspaceId: string;
}

/*
 * Mirrors a draft's text into Slack through the desktop session. The draft only becomes
 * Slack-owned once Slack confirms, so a failed write never lets an import remove it.
 * Attachments stay in Avazal, so a draft with files but no text clears Slack's copy and
 * stays Avazal-owned.
 */
export const writeSlackDraft = async (
  session: SlackDraftSession | null,
  conversation: Conversation | undefined,
  key: DraftKey,
  content: RichText | null
): Promise<SavedSource> => {
  if (session === null || conversation === undefined) {
    return "avazal";
  }
  const text = content === null || isBlankRichText(content) ? null : content;
  try {
    await runSlackAction(session.call, {
      _tag: "SetDraft",
      workspaceId: session.workspaceId,
      conversationId: conversation.externalId,
      threadRootId: key.threadRootId,
      content: text,
    });
    return text === null ? "avazal" : "slack";
  } catch {
    return "avazal";
  }
};
