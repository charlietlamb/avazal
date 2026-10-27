import type { Conversation } from "@avazal/schema/chat";
import type { ScheduledMessage } from "@avazal/schema/chat-api";
import type { ExternalId } from "@avazal/schema/chat-ids";
import type { RichText } from "@avazal/schema/chat-rich-text";
import { useRef } from "react";
import { conversationTitle, isDirect } from "@/chat/chat-directory";
import { useChatWrite } from "@/chat/composer/chat-write";
import { uploadedFiles } from "@/chat/composer/composer-state";
import { useChatSend } from "@/chat/composer/use-chat-send";
import { useComposer } from "@/chat/composer/use-composer";
import { useDraftSync } from "@/chat/composer/use-draft-sync";
import { useScheduled } from "@/chat/composer/use-scheduled";
import { useShareSnippet } from "@/chat/composer/use-share-snippet";
import { useTypingSignal } from "@/chat/use-realtime";
import { useChatDirectory } from "@/components/chat/chat-context";
import { AlsoSendRow } from "@/components/chat/composer/also-send-row";
import { ComposerSurface } from "@/components/chat/composer/composer-surface";
import { ScheduledBanner } from "@/components/chat/composer/scheduled-banner";
import { SendSplitButton } from "@/components/chat/composer/send-split-button";
import { SnippetDialog } from "@/components/chat/composer/snippet-dialog";
import { TypingIndicator } from "@/components/chat/typing-indicator";

const IGNORE = () => undefined;

export function ChatComposer({
  className,
  conversation,
  onEditLast,
  placeholder,
  threadRootId = null,
}: {
  readonly className?: string;
  readonly conversation: Conversation;
  readonly onEditLast?: () => void;
  readonly placeholder: string;
  readonly threadRootId?: ExternalId | null;
}) {
  const { seed } = useChatWrite();
  const { members } = useChatDirectory();
  const chat = useChatSend(conversation);
  const scheduled = useScheduled(conversation, threadRootId);
  const share = useShareSnippet(conversation, threadRootId, chat);
  const target = threadRootId === null ? "stream" : "thread";
  const restore = useRef<(content: RichText) => void>(IGNORE);
  const draft = useDraftSync(conversation, threadRootId, restore);
  const typing = useTypingSignal(conversation.id, threadRootId);
  const composer = useComposer({
    conversation,
    initial: draft.initial,
    onBlur: draft.flush,
    onChange: (content) => {
      draft.changed(content);
      typing(content);
    },
    mode:
      threadRootId === null
        ? { kind: "new" }
        : { kind: "thread", rootId: threadRootId, alsoSend: false },
    seed: seed?.target === target ? seed : null,
    onEditLast,
    onSubmit: (submission) =>
      chat.send({
        conversationId: conversation.id,
        threadRootId,
        broadcast: submission.alsoSend,
        content: submission.content,
        files: submission.files,
      }),
  });
  const { dispatch, editor, state } = composer;
  restore.current = (content) => editor.load(content, false);

  const scheduleAt = (sendAt: Date) => {
    if (!composer.ready) {
      return;
    }
    scheduled
      .schedule({
        content: editor.read(),
        sendAt,
        fileIds: uploadedFiles(state).map((file) => file.fileId),
        ...(threadRootId === null ? {} : { threadRootId }),
      })
      .then(() => {
        editor.clear();
        dispatch({ type: "sent" });
      }, IGNORE);
  };

  const sendNow = (item: ScheduledMessage) =>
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
  const alsoSendLabel = isDirect(conversation)
    ? `Also send to ${title}`
    : `Also send to #${title}`;

  return (
    <>
      <ComposerSurface
        below={
          <TypingIndicator
            conversationId={conversation.id}
            threadRootId={threadRootId}
          />
        }
        className={className}
        composer={composer}
        extras={
          state.mode.kind === "thread" ? (
            <AlsoSendRow
              checked={state.mode.alsoSend}
              label={alsoSendLabel}
              onToggle={() => dispatch({ type: "alsoSendToggled" })}
            />
          ) : null
        }
        header={
          scheduled.scheduled.length === 0 ? null : (
            <ScheduledBanner
              busy={scheduled.pending}
              onCancel={(item) => scheduled.cancel(item).catch(IGNORE)}
              onEdit={(item) =>
                scheduled
                  .cancel(item)
                  .then(() => editor.load(item.content), IGNORE)
              }
              onSendNow={sendNow}
              scheduled={scheduled.scheduled}
            />
          )
        }
        label={placeholder}
        placeholder={placeholder}
        trailing={
          <SendSplitButton
            menu={
              scheduled.enabled
                ? {
                    open: state.menu === "schedule",
                    onOpenChange: (open) =>
                      dispatch({
                        type: "menu",
                        menu: open ? "schedule" : "none",
                      }),
                  }
                : null
            }
            onSchedule={scheduleAt}
            onSend={composer.submit}
            picking={seed?.target === target && seed.picking}
            ready={composer.ready}
          />
        }
      />
      {state.dialog === "snippet" ? (
        <SnippetDialog
          error={share.error === null ? null : "Couldn't share the snippet."}
          onClose={() => dispatch({ type: "dialog", dialog: "none" })}
          onShare={(snippet) =>
            share.mutate(snippet, {
              onSuccess: () => dispatch({ type: "dialog", dialog: "none" }),
            })
          }
          open
          sharing={share.isPending}
        />
      ) : null}
    </>
  );
}
