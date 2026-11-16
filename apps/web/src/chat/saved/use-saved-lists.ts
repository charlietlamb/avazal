import type { ScheduledMessage } from "@avazal/schema/chat/api/write";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { DraftKey, DraftsPage } from "@avazal/schema/chat/messages/saved";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useSlackSession } from "@/chat/channels/use-slack-actions";
import { withDraft, withoutDraft } from "@/chat/composer/drafts/draft-sync";
import { writeSlackDraft } from "@/chat/composer/drafts/slack-draft";
import { useChatWrite } from "@/chat/composer/sending/chat-write";
import { chatKeys } from "@/chat/data/chat-keys";
import { scheduledQuery } from "@/chat/data/chat-queries";
import { useSettledFailure } from "@/chat/data/query-failure";
import { conversationWithId } from "@/chat/directory/chat-directory";
import { useSavedBackend } from "@/chat/saved/saved-backend";
import { draftsQuery, sentQuery } from "@/chat/saved/saved-queries";
import { patchChatSearch } from "@/chat/search/chat-search-patches";
import { showChatNotice } from "@/components/chat/feedback/chat-toasts";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { INLINE_ERRORS } from "@/errors/error-policy";

export function useSavedLists(
  workspaceId: ChatWorkspaceId | null,
  scheduleEnabled: boolean
) {
  const saved = useSavedBackend();
  const { backend } = useChatWrite();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const session = useSlackSession();
  const { conversations } = useChatDirectory();
  const slackDraft = (key: DraftKey, content: RichText | null) =>
    writeSlackDraft(
      session,
      conversationWithId(conversations, key.conversationId),
      key,
      content
    );
  const draftsOptions = draftsQuery(workspaceId, saved);
  const scheduledOptions = scheduledQuery(
    scheduleEnabled ? workspaceId : null,
    backend.scheduled
  );
  const drafts = useQuery(draftsOptions);
  const scheduled = useQuery(scheduledOptions);
  const sent = useQuery(sentQuery(workspaceId, saved));

  const patchDrafts = (update: (page: DraftsPage) => DraftsPage) =>
    queryClient.setQueryData(draftsOptions.queryKey, (page) =>
      update(page ?? { drafts: [] })
    );
  const dropScheduled = (item: ScheduledMessage) =>
    queryClient.setQueryData(scheduledOptions.queryKey, (current) =>
      (current ?? []).filter((entry) => entry.id !== item.id)
    );
  const failed = (title: string) => () =>
    showChatNotice(`chat-saved-${title}`, title);

  const removeDraft = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: async (key: DraftKey) => {
      await slackDraft(key, null);
      await saved.deleteDraft(key);
    },
    onMutate: (key) => {
      const before = queryClient.getQueryData(draftsOptions.queryKey);
      patchDrafts((page) => withoutDraft(page, key));
      return before;
    },
    onError: (_error, _key, before) => {
      queryClient.setQueryData(draftsOptions.queryKey, before);
      failed("Couldn't delete the draft")();
    },
  });

  const cancel = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: (item: ScheduledMessage) =>
      backend.unschedule(item.conversationId, item.id),
    onSuccess: (_result, item) => dropScheduled(item),
    onError: failed("Couldn't cancel the scheduled message"),
  });

  const edit = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: async (item: ScheduledMessage) => {
      await backend.unschedule(item.conversationId, item.id);
      const key = {
        conversationId: item.conversationId,
        threadRootId: item.threadRootId,
      };
      const source = await slackDraft(key, item.content);
      return saved.saveDraft({
        ...key,
        content: item.content,
        files: [],
        source,
      });
    },
    onSuccess: (draft, item) => {
      dropScheduled(item);
      patchDrafts((page) => withDraft(page, draft));
      navigate({
        to: ".",
        search: patchChatSearch({
          kind: "conversation",
          conversationId: item.conversationId,
          threadId: item.threadRootId,
        }),
      }).catch(() => undefined);
    },
    onError: failed("Couldn't edit the scheduled message"),
  });

  const sendNow = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: async (item: ScheduledMessage) => {
      await backend.unschedule(item.conversationId, item.id);
      return backend.send(item.conversationId, {
        content: item.content,
        ...(item.threadRootId === null
          ? {}
          : { threadRootId: item.threadRootId }),
      });
    },
    onSuccess: (_message, item) => {
      dropScheduled(item);
      queryClient
        .invalidateQueries({ queryKey: chatKeys.sent(workspaceId) })
        .catch(() => undefined);
    },
    onError: failed("Couldn't send the scheduled message"),
  });

  const failures = {
    drafts: useSettledFailure(drafts, `${workspaceId}:drafts`),
    scheduled: useSettledFailure(scheduled, `${workspaceId}:scheduled`),
    sent: useSettledFailure(sent, `${workspaceId}:sent`),
  };

  return {
    failures,
    drafts: drafts.data?.drafts ?? null,
    scheduled: scheduled.data ?? null,
    sent: sent.data ?? null,
    busy: cancel.isPending || edit.isPending || sendNow.isPending,
    removeDraft: (key: DraftKey) => removeDraft.mutate(key),
    cancel: (item: ScheduledMessage) => cancel.mutate(item),
    edit: (item: ScheduledMessage) => edit.mutate(item),
    sendNow: (item: ScheduledMessage) => sendNow.mutate(item),
  };
}
