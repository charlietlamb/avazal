import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useState } from "react";
import { createOutbox } from "@/chat/composer/outbox/outbox";
import type { ChatWrite } from "@/chat/composer/sending/chat-write";
import type { ChatData } from "@/chat/data/chat-data";
import type { ChatView } from "@/chat/view/chat-view";
import { fixtureBackend } from "@/components/dev/chat/backends/chat-composer-backend";
import { FIXTURE_SCHEDULED } from "@/components/dev/chat/backends/chat-saved-backend";
import {
  type ComposerScene,
  composerSeed,
  sceneConversationPatch,
  sceneOutbox,
  sceneScheduled,
} from "@/components/dev/chat/scenes/chat-composer-scenes";
import { useStore } from "@/lib/storage/external-store";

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
  const sent = useStore(preview.sent);
  return { data: withSent(data, sent, scene), write: preview.write };
}
