import type { Member } from "@avazal/schema/chat";
import type { ScheduledMessage } from "@avazal/schema/chat-api";
import { type ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";
import { plainText } from "@avazal/schema/chat-rich-text";
import type { ComposerBackend } from "@/chat/composer/chat-write";
import { pendingId, pendingMessage } from "@/chat/composer/outbox";
import { FIXTURE_WORKSPACE_ID } from "@/components/dev/chat-fixture-board";
import { MailRequestError } from "@/mail/mail-api";

const DELAY_MS = 700;
const PROGRESS_STEPS = 5;
const FAIL_WORD = "fail";

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

export interface SentStore {
  readonly add: (message: ChatMessage) => void;
  readonly messages: () => readonly ChatMessage[];
  readonly subscribe: (listener: () => void) => () => void;
}

const createSentStore = (): SentStore => {
  let current: readonly ChatMessage[] = [];
  const listeners = new Set<() => void>();
  return {
    messages: () => current,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    add: (message) => {
      current = [...current, message];
      for (const listener of listeners) {
        listener();
      }
    },
  };
};

const matches = (member: Member, query: string) =>
  [member.name, member.displayName ?? ""].some((name) =>
    name
      .toLowerCase()
      .split(" ")
      .some((word) => word.startsWith(query))
  );

const MINUTE_MS = 60_000;

export const fixtureBackend = ({
  me,
  members,
  now,
  scheduled,
}: {
  readonly me: ExternalId | null;
  readonly now: Date;
  readonly members: readonly Member[];
  readonly scheduled: readonly ScheduledMessage[];
}) => {
  const sent = createSentStore();
  const clock = () =>
    new Date(now.getTime() + (sent.messages().length + 1) * MINUTE_MS);
  let queue = scheduled;
  const backend: ComposerBackend = {
    typing: async () => undefined,
    members: async (_workspaceId, query) => {
      await wait(DELAY_MS / 4);
      return members.filter((member) => matches(member, query.toLowerCase()));
    },
    send: async (conversationId: ConversationId, body) => {
      await wait(DELAY_MS);
      if (plainText(body.content).toLowerCase().includes(FAIL_WORD)) {
        throw new MailRequestError("/dev/send", 502);
      }
      const at = clock();
      const message: ChatMessage = {
        ...pendingMessage(
          {
            id: pendingId("sent"),
            conversationId,
            workspaceId: FIXTURE_WORKSPACE_ID,
            threadRootId: body.threadRootId ?? null,
            broadcast: body.broadcast ?? false,
            content: body.content,
            files: [],
            createdAt: at,
            status: { _tag: "Sending" },
          },
          me
        ),
        id: ExternalId.make((at.getTime() / 1000).toFixed(6)),
        thread:
          body.threadRootId === undefined
            ? null
            : {
                rootId: body.threadRootId,
                replyCount: 0,
                replyMemberIds: [],
                latestReplyAt: null,
                broadcast: body.broadcast ?? false,
                locked: false,
                following: true,
                rootPreview: null,
              },
      };
      sent.add(message);
      return message;
    },
    schedule: async (conversationId, body) => {
      await wait(DELAY_MS / 2);
      const created: ScheduledMessage = {
        id: ExternalId.make(`Q${Date.now()}`),
        conversationId,
        threadRootId: body.threadRootId ?? null,
        sendAt: body.sendAt,
        content: body.content,
      };
      queue = [...queue, created];
      return created;
    },
    scheduled: async () => {
      await wait(DELAY_MS / 4);
      return queue;
    },
    unschedule: async (_conversationId, scheduledId) => {
      await wait(DELAY_MS / 2);
      queue = queue.filter((item) => item.id !== scheduledId);
    },
    upload: async (_workspaceId, file, name, options) => {
      for (const step of Array.from({ length: PROGRESS_STEPS }, (_, i) => i)) {
        await wait(DELAY_MS / PROGRESS_STEPS);
        options.onProgress?.((step + 1) / PROGRESS_STEPS);
      }
      if (name.toLowerCase().includes(FAIL_WORD)) {
        throw new MailRequestError("/dev/upload", 500);
      }
      return {
        fileId: ExternalId.make(`F${Date.now()}`),
        name,
        mimeType: file.type || "application/octet-stream",
        size: file.size,
      };
    },
  };
  return { backend, sent };
};
