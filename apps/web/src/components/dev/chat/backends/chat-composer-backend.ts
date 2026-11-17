import { tsOf } from "@avazal/fixtures/chat-board-builders";
import type { StartRunDraft } from "@avazal/schema/agents/run-selection";
import { HarnessId } from "@avazal/schema/agents/runs/harness";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { ScheduledMessage } from "@avazal/schema/chat/api/write";
import { type ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { Schema } from "effect";
import { pendingId, pendingMessage } from "@/chat/composer/outbox/outbox";
import type { ComposerBackend } from "@/chat/composer/sending/chat-write";
import { FIXTURE_WORKSPACE_ID } from "@/components/dev/chat/fixtures/chat-fixture-board";
import { settle } from "@/components/dev/settle";
import { ApiError } from "@/lib/network/api";
import { createStore } from "@/lib/storage/external-store";

const DELAY_MS = 700;
const PROGRESS_STEPS = 5;
const FAIL_WORD = "fail";

const MINUTE_MS = 60_000;

const targetOf = (draft: StartRunDraft) => {
  if ("deviceId" in draft) {
    return { id: draft.folderId, label: draft.folderId };
  }
  return draft.targetId === null
    ? null
    : { id: draft.targetId, label: draft.targetId };
};

const harnessOf = (connectionId: string): HarnessId => {
  const harness = connectionId.replace("acred_", "");
  return Schema.is(HarnessId)(harness) ? harness : "fake";
};

export const fixtureBackend = ({
  me,
  now,
  scheduled,
}: {
  readonly me: ExternalId | null;
  readonly now: Date;
  readonly scheduled: readonly ScheduledMessage[];
}) => {
  const sent = createStore<readonly ChatMessage[]>([]);
  const clock = () =>
    new Date(now.getTime() + (sent.get().length + 1) * MINUTE_MS);
  let queue = scheduled;
  const backend: ComposerBackend = {
    now: clock,
    typing: async () => undefined,
    recordSent: () => Promise.reject(new ApiError("/dev/sent", 404)),
    send: async (conversationId: ConversationId, body) => {
      await settle(undefined, DELAY_MS);
      if (plainText(body.content).toLowerCase().includes(FAIL_WORD)) {
        throw new ApiError("/dev/send", 502);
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
        id: tsOf(at),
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
                replyApps: [],
              },
      };
      sent.set([...sent.get(), message]);
      return message;
    },
    schedule: async (conversationId, body) => {
      await settle(undefined, DELAY_MS / 2);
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
      await settle(undefined, DELAY_MS / 4);
      return queue;
    },
    unschedule: async (_conversationId, scheduledId) => {
      await settle(undefined, DELAY_MS / 2);
      queue = queue.filter((item) => item.id !== scheduledId);
    },
    startRun: async (draft) => {
      await settle(undefined, DELAY_MS);
      const at = clock();
      return {
        id: AgentRunId.make(`arun_${at.getTime()}`),
        harness:
          "deviceId" in draft ? draft.harness : harnessOf(draft.connectionId),
        connectionId: "deviceId" in draft ? null : draft.connectionId,
        deviceId: "deviceId" in draft ? draft.deviceId : null,
        access: "key",
        title: draft.prompt.split("\n")[0] ?? draft.prompt,
        target: targetOf(draft),
        state: "queued",
        externalUrl: null,
        replyId: null,
        source: draft.source,
        bound: draft.bound,
        requesterId: "usr_preview",
        lastSeq: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    },
    upload: async (_workspaceId, file, name, options) => {
      for (const step of Array.from({ length: PROGRESS_STEPS }, (_, i) => i)) {
        await settle(undefined, DELAY_MS / PROGRESS_STEPS);
        options.onProgress?.((step + 1) / PROGRESS_STEPS);
      }
      if (name.toLowerCase().includes(FAIL_WORD)) {
        throw new ApiError("/dev/upload", 500);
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
