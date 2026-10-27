import type { Conversation } from "@avazal/schema/chat";
import type { ScheduledMessage } from "@avazal/schema/chat-api";
import type { ExternalId } from "@avazal/schema/chat-ids";
import type { RichText } from "@avazal/schema/chat-rich-text";
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { conversationTitle, isDirect } from "@/chat/chat-directory";
import { useChatWrite } from "@/chat/composer/chat-write";
import { useChatSend } from "@/chat/composer/use-chat-send";
import { useComposerEngine } from "@/chat/composer/use-composer-engine";
import { useDraftSync } from "@/chat/composer/use-draft-sync";
import { useScheduled } from "@/chat/composer/use-scheduled";
import { useShareSnippet } from "@/chat/composer/use-share-snippet";
import { useTypingSignal } from "@/chat/use-realtime";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ComposerProvider } from "@/components/chat/composer/composer-provider";
import { ConversationComposerContext } from "@/components/chat/composer/conversation-composer-context";

const IGNORE = () => undefined;

export function ConversationComposerProvider({
  children,
  conversation,
  onEditLast,
  placeholder,
  threadRootId,
}: {
  readonly children: ReactNode;
  readonly conversation: Conversation;
  readonly onEditLast?: () => void;
  readonly placeholder: string;
  readonly threadRootId: ExternalId | null;
}) {
  const { seed } = useChatWrite();
  const { members } = useChatDirectory();
  const chat = useChatSend(conversation);
  const scheduled = useScheduled(conversation, threadRootId);
  const share = useShareSnippet(conversation, threadRootId, chat);
  const target = threadRootId === null ? "stream" : "thread";
  const ownSeed = seed?.target === target ? seed : null;
  const restore = useRef<(content: RichText) => void>(IGNORE);
  const draft = useDraftSync(conversation, threadRootId, restore);
  const typing = useTypingSignal(conversation.id, threadRootId);
  const composer = useComposerEngine({
    attach: true,
    conversation,
    initial: draft.initial,
    label: placeholder,
    mode:
      threadRootId === null
        ? { kind: "new" }
        : { kind: "thread", rootId: threadRootId, alsoSend: false },
    onBlur: draft.flush,
    onChange: (content) => {
      draft.changed(content);
      typing(content);
    },
    onEditLast,
    onSubmit: (submission) =>
      chat.send({
        conversationId: conversation.id,
        threadRootId,
        broadcast: submission.alsoSend,
        content: submission.content,
        files: submission.files,
      }),
    placeholder,
    seed: ownSeed,
  });
  useLayoutEffect(() => {
    restore.current = composer.restore;
  }, [composer.restore]);

  const schedule = (sendAt: Date) => {
    if (!composer.state.ready) {
      return;
    }
    scheduled
      .schedule({
        content: composer.read(),
        sendAt,
        fileIds: composer.files().map((file) => file.fileId),
        ...(threadRootId === null ? {} : { threadRootId }),
      })
      .then(composer.reset, IGNORE);
  };

  const sendScheduledNow = (item: ScheduledMessage) =>
    scheduled.cancel(item).then(
      () =>
        chat.send({
          conversationId: conversation.id,
          threadRootId: item.threadRootId,
          broadcast: false,
          content: item.content,
          files: [],
        }),
      IGNORE
    );

  const title = conversationTitle(conversation, members);

  return (
    <ComposerProvider
      actions={composer.actions}
      meta={composer.meta}
      state={composer.state}
    >
      <ConversationComposerContext
        value={{
          state: {
            picking: ownSeed?.picking ?? false,
            scheduled: scheduled.scheduled,
            scheduleEnabled: scheduled.enabled,
            scheduling: scheduled.pending,
            shareFailed: share.error !== null,
            sharing: share.isPending,
          },
          actions: {
            cancelScheduled: (item) => {
              scheduled.cancel(item).catch(IGNORE);
            },
            editScheduled: (item) => {
              scheduled
                .cancel(item)
                .then(() => composer.actions.load(item.content), IGNORE);
            },
            schedule,
            sendScheduledNow: (item) => {
              sendScheduledNow(item).catch(IGNORE);
            },
            share: (snippet) =>
              share.mutate(snippet, {
                onSuccess: () => composer.actions.openDialog("none"),
              }),
          },
          meta: {
            alsoSendLabel: isDirect(conversation)
              ? `Also send to ${title}`
              : `Also send to #${title}`,
            threadRootId,
          },
        }}
      >
        {children}
      </ConversationComposerContext>
    </ComposerProvider>
  );
}
