import type { ChatMessage } from "@avazal/schema/chat-message";
import { useState, useSyncExternalStore } from "react";
import type { ChatData } from "@/chat/chat-data";
import type { ChatView } from "@/chat/chat-view";
import type { ChatWrite } from "@/chat/composer/chat-write";
import { createOutbox } from "@/chat/composer/outbox";
import { fixtureBackend } from "@/components/dev/chat-composer-backend";
import {
  type ComposerScene,
  composerSeed,
  sceneConversationPatch,
  sceneOutbox,
  sceneScheduled,
} from "@/components/dev/chat-composer-scenes";
import { FIXTURE_SCHEDULED } from "@/components/dev/chat-saved-backend";

const inStream = (message: ChatMessage) =>
  message.thread === null || message.thread.broadcast;

const withSent = (
  data: ChatData,
  sent: readonly ChatMessage[],
  scene: ComposerScene | null
): ChatData => {
  const page = data.messages.data;
  const thread = data.thread.data;
  return {
    ...data,
    messages:
      page === null
        ? data.messages
        : {
            ...data.messages,
            data: {
              ...page,
              conversation: {
                ...page.conversation,
                ...sceneConversationPatch(scene),
              },
              messages: [
                ...page.messages,
                ...sent.filter(
                  (message) =>
                    message.conversationId === page.conversation.id &&
                    inStream(message)
                ),
              ],
            },
          },
    thread:
      thread === null
        ? data.thread
        : {
            ...data.thread,
            data: {
              ...thread,
              replies: [
                ...thread.replies,
                ...sent.filter(
                  (message) => message.thread?.rootId === thread.root.id
                ),
              ],
            },
          },
  };
};

export function useComposerPreview(
  scene: ComposerScene | null,
  data: ChatData,
  view: ChatView,
  now: Date
) {
  const [preview] = useState(() => {
    const conversationId =
      view.kind === "conversation" ? view.conversationId : null;
    const { backend, sent } = fixtureBackend({
      me: data.connection.data?.account.memberId ?? null,
      members: data.sidebar.data?.members ?? [],
      now,
      scheduled:
        view.kind === "drafts" && data.sidebar.data !== null
          ? FIXTURE_SCHEDULED
          : sceneScheduled(scene, conversationId, now),
    });
    const write: ChatWrite = {
      backend,
      outbox: createOutbox(sceneOutbox(scene, conversationId, now)),
      seed: composerSeed(scene),
    };
    return { sent, write };
  });
  const sent = useSyncExternalStore(
    preview.sent.subscribe,
    preview.sent.messages,
    preview.sent.messages
  );
  return { data: withSent(data, sent, scene), write: preview.write };
}
