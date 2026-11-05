import type { ActivityPage, MessagePage } from "@avazal/schema/chat-api";
import type { ConversationId } from "@avazal/schema/chat-ids";
import { plainText } from "@avazal/schema/chat-rich-text";
import { shortcodeText } from "@avazal/schema/emoji-text";
import { type QueryKey, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useRef } from "react";
import {
  conversationTitle,
  conversationWithId,
  isDirect,
  type Members,
  speakerOf,
} from "@/chat/chat-directory";
import { isActivityKey, isMessagesKey, isWorkspaceKey } from "@/chat/chat-keys";
import type { ChatView } from "@/chat/chat-view";
import { chatViewLink } from "@/chat/chat-view-link";
import { chatNotifier } from "@/chat/notify";
import {
  type FocusedPlace,
  type NoticeCandidate,
  type NoticeDecision,
  type NotifyContext,
  noticesFor,
  noticeText,
} from "@/chat/notify-rules";
import { useChatPreferences } from "@/chat/use-chat-preferences";
import {
  type ChatDirectory,
  useChatDirectory,
} from "@/components/chat/chat-context";
import { windowAttended } from "@/lib/window-attention";

const focusedPlace = (view: ChatView): FocusedPlace | null =>
  view.kind === "conversation" && windowAttended()
    ? { conversationId: view.conversationId, threadRootId: view.threadId }
    : null;

const candidatesIn = (
  queryKey: QueryKey,
  data: unknown
): readonly NoticeCandidate[] => {
  if (data === undefined) {
    return [];
  }
  if (isActivityKey(queryKey)) {
    return (data as ActivityPage).items.map((item) => ({
      kind: item.kind,
      message: item.message,
    }));
  }
  if (isMessagesKey(queryKey)) {
    return (data as MessagePage).messages.map((message) => ({
      kind: "message" as const,
      message,
    }));
  }
  return [];
};

const placeOf = (
  directory: ChatDirectory,
  members: Members,
  conversationId: ConversationId
) => {
  const conversation = conversationWithId(
    directory.conversations,
    conversationId
  );
  if (conversation === undefined) {
    return "a conversation";
  }
  const title = conversationTitle(conversation, members);
  return isDirect(conversation) ? title : `#${title}`;
};

export function useChatNotifications({
  muted,
  view,
}: {
  readonly muted: ReadonlySet<ConversationId>;
  readonly view: ChatView;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const directory = useChatDirectory();
  const { preferences } = useChatPreferences();
  const since = useRef(new Date());
  const seen = useRef(new Set<string>());
  const { workspaceId } = directory;

  const show = (decision: NoticeDecision) => {
    const members = directory.members;
    const { message } = decision;
    const notice = noticeText({
      author: speakerOf(message.author, members).name,
      place: placeOf(directory, members, message.conversationId),
      preview: shortcodeText(plainText(message.content)),
      reason: decision.reason,
      showPreview: preferences.showPreview,
    });
    const link = chatViewLink(router, {
      kind: "conversation",
      conversationId: message.conversationId,
      threadId: decision.threadRootId,
    });
    chatNotifier().show(
      { id: message.id, path: link.path, ...notice },
      link.open
    );
  };
  const evaluate = useEffectEvent((candidates: readonly NoticeCandidate[]) => {
    const context: NotifyContext = {
      focused: focusedPlace(view),
      me: directory.me,
      muted,
      prefs: preferences,
      seen: seen.current,
      since: since.current,
    };
    for (const decision of noticesFor(candidates, context)) {
      seen.current.add(decision.message.id);
      show(decision);
    }
  });

  useEffect(() => {
    if (workspaceId === null) {
      return;
    }
    return queryClient.getQueryCache().subscribe((event) => {
      if (
        event.type === "updated" &&
        event.action.type === "success" &&
        isWorkspaceKey(event.query.queryKey, workspaceId)
      ) {
        evaluate(candidatesIn(event.query.queryKey, event.query.state.data));
      }
    });
  }, [queryClient, workspaceId]);
}
