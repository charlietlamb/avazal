import type { ActivityPage, MessagePage } from "@avazal/schema/chat-api";
import type { ConversationId } from "@avazal/schema/chat-ids";
import { plainText } from "@avazal/schema/chat-rich-text";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import {
  conversationTitle,
  conversationWithId,
  isDirect,
  type Members,
  speakerOf,
} from "@/chat/chat-directory";
import { workspaceKey } from "@/chat/chat-queries";
import { type ChatView, patchChatSearch } from "@/chat/chat-view";
import { shortcodeText } from "@/chat/emoji";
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

const focusedPlace = (view: ChatView): FocusedPlace | null =>
  view.kind === "conversation" &&
  document.visibilityState === "visible" &&
  document.hasFocus()
    ? { conversationId: view.conversationId, threadRootId: view.threadId }
    : null;

const cachedCandidates = (
  queryClient: QueryClient,
  base: readonly unknown[]
): readonly NoticeCandidate[] => [
  ...queryClient
    .getQueriesData<ActivityPage>({ queryKey: [...base, "activity"] })
    .flatMap(([, page]) =>
      (page?.items ?? []).map((item) => ({
        kind: item.kind,
        message: item.message,
      }))
    ),
  ...queryClient
    .getQueriesData<MessagePage>({ queryKey: [...base, "messages"] })
    .flatMap(([, page]) =>
      (page?.messages ?? []).map((message) => ({
        kind: "message" as const,
        message,
      }))
    ),
];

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
  const navigate = useNavigate();
  const directory = useChatDirectory();
  const { preferences } = useChatPreferences();
  const since = useRef(new Date());
  const seen = useRef(new Set<string>());
  const latest = useRef({ directory, muted, preferences, view });
  latest.current = { directory, muted, preferences, view };
  const { workspaceId } = directory;

  useEffect(() => {
    if (workspaceId === null) {
      return;
    }
    const base = workspaceKey(workspaceId);
    const show = (decision: NoticeDecision) => {
      const current = latest.current;
      const members = current.directory.members;
      const { message } = decision;
      const notice = noticeText({
        author: speakerOf(message.author, members).name,
        place: placeOf(current.directory, members, message.conversationId),
        preview: shortcodeText(plainText(message.content)),
        reason: decision.reason,
        showPreview: current.preferences.showPreview,
      });
      chatNotifier().show({ id: message.id, ...notice }, () => {
        navigate({
          to: ".",
          search: patchChatSearch({
            kind: "conversation",
            conversationId: message.conversationId,
            threadId: decision.threadRootId,
          }),
        }).catch(() => undefined);
      });
    };
    const evaluate = () => {
      const current = latest.current;
      const context: NotifyContext = {
        focused: focusedPlace(current.view),
        me: current.directory.me,
        muted: current.muted,
        prefs: current.preferences,
        seen: seen.current,
        since: since.current,
      };
      for (const decision of noticesFor(
        cachedCandidates(queryClient, base),
        context
      )) {
        seen.current.add(decision.message.id);
        show(decision);
      }
    };
    return queryClient.getQueryCache().subscribe((event) => {
      if (
        event.type === "updated" &&
        event.action.type === "success" &&
        event.query.queryKey[1] === workspaceId
      ) {
        evaluate();
      }
    });
  }, [navigate, queryClient, workspaceId]);
}
