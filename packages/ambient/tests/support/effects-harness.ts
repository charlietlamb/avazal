import { RunSettled } from "@avazal/agents/ports/run-settled";
import { ConnectionsLive } from "@avazal/agents/repositories/connections";
import { RunStoreLive } from "@avazal/agents/repositories/run-store";
import { HarnessesLive } from "@avazal/agents/services/harnesses";
import { RunWakeLive } from "@avazal/agents/services/run-wake";
import { Rejected } from "@avazal/chat/domain/errors";
import {
  SlackSurfaces,
  type SurfaceError,
} from "@avazal/chat/ports/slack-surfaces";
import {
  ChatAccounts,
  ChatAccountsLive,
} from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatPreferencesStoreLive } from "@avazal/chat/repositories/chat-preferences";
import { ChatStore, ChatStoreLive } from "@avazal/chat/repositories/chat-store";
import { ChatLaterLive } from "@avazal/chat/repositories/messages/chat-later";
import { ReminderChangesLive } from "@avazal/chat/services/reminder-changes";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { SealedTablesLive } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { chatConversation } from "@avazal/db/schema";
import { seedMember, seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { JobQueueError } from "@avazal/jobs";
import {
  type ChatProviderId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { textSection } from "@avazal/schema/chat/messages/rich-text";
import type { Member } from "@avazal/schema/principal";
import { ObjectRefs } from "@avazal/schema/refs/object-refs";
import type {
  BotMessage,
  BotTarget,
  DmRef,
} from "@avazal/schema/slack/messages";
import type { FieldValue, TaskValueUpdate } from "@avazal/schema/tasks/tasks";
import { FetchHttpClient } from "@effect/platform";
import { eq } from "drizzle-orm";
import { ConfigProvider, Effect, Layer, Option } from "effect";
import {
  type AmbientJob,
  ambientDedupOf,
  ambientGroupOf,
} from "../../src/domain/jobs";
import { AmbientQueue } from "../../src/ports/ambient-queue";
import { LabelStoreLive } from "../../src/repositories/label-store";
import { LinkStoreLive } from "../../src/repositories/link-store";
import { ReceiptStoreLive } from "../../src/repositories/receipt-store";
import { TriggerStoreLive } from "../../src/repositories/trigger-store";
import { AmbientEffectsLive } from "../../src/services/ambient-effects";
import { BrainLinksLive } from "../../src/services/brain-links";
import { NoticeDeliveryLive } from "../../src/services/notices/deliver-notice";
import { NoticeBlocks } from "../../src/services/notices/notice-blocks";
import { NoticeViewsLive } from "../../src/services/notices/notice-views";
import { AmbientNoticesLive } from "../../src/services/notices/notices";
import {
  RunNotices,
  RunNoticesLive,
} from "../../src/services/notices/run-notices";
import { SentNoticesLive } from "../../src/services/sent-notices";
import { TriggerNoticesLive } from "../../src/services/trigger-notices";

export const x = (value: string) => ExternalId.make(value);
const CHANNEL = x("C0EFFECTS");
export const LIST = x("F0BUGS");
const TITLE_FIELD = "Col0TITLE";

export const deleted: string[] = [];

export const STATUS_FIELD = "Col0STATUS";
export const OPEN_TASK = x("Rec0OPEN");

export const taskWrites = {
  values: new Map<string, FieldValue>(),
  writes: [] as TaskValueUpdate[],
  failOn: null as string | null,
};

const chatSurfaces = Layer.mock(ChatSurfaces, {
  tasks: () =>
    Effect.sync(
      () =>
        ({
          fields: [
            {
              id: TITLE_FIELD,
              name: "Title",
              type: { _tag: "Text" },
              role: "title",
              editable: true,
              system: false,
            },
            {
              id: STATUS_FIELD,
              name: "Status",
              type: {
                _tag: "Choice",
                variant: "status",
                multi: false,
                options: [
                  { id: "todo", label: "To do", color: null, group: null },
                  { id: "doing", label: "Doing", color: null, group: null },
                ],
              },
              role: "status",
              editable: true,
              system: false,
            },
          ],
          tasks: [
            {
              id: OPEN_TASK,
              values: {
                [TITLE_FIELD]: {
                  _tag: "Text",
                  rich: textSection("Fix export"),
                },
                ...Object.fromEntries(taskWrites.values),
              },
            },
          ],
        }) as never
    ),
  updateTask: (_session, _conversation, _list, _item, update) =>
    Effect.suspend(() => {
      if (taskWrites.failOn === update.fieldId) {
        taskWrites.failOn = null;
        return Effect.fail(
          new Rejected({ reason: "Slack refused the write." }) as never
        );
      }
      taskWrites.writes.push(update);
      taskWrites.values.set(update.fieldId, update.value);
      return Effect.succeed({} as never);
    }),
  createTask: (_session, _conversation, _list, create) =>
    Effect.succeed({
      id: x(`Rec${Object.keys(create.values).length}${deleted.length}`),
    } as never),
  deleteTask: (_session, _conversation, _list, itemId) =>
    Effect.sync(() => {
      deleted.push(itemId);
    }),
});

export interface Posted {
  readonly message: BotMessage;
  readonly to: BotTarget;
}

export const slack = {
  posted: [] as Posted[],
  failures: [] as SurfaceError[],
  crashAfterPost: false,
};

const slackSurfaces = Layer.mock(SlackSurfaces, {
  postBlocks: (to, message) =>
    Effect.suspend(() => {
      const failure = slack.failures.shift();
      if (failure !== undefined) {
        return Effect.fail(failure);
      }
      slack.posted.push({ to, message });
      const dm: DmRef = {
        workspaceId: to.workspaceId,
        channel: `D0${to.userExternalId}`,
        ts: `${slack.posted.length}.000100`,
      };
      if (slack.crashAfterPost) {
        slack.crashAfterPost = false;
        return Effect.interrupt;
      }
      return Effect.succeed(dm);
    }),
});

export const templateBlocks = {
  message: Option.none<BotMessage>(),
};

const noticeBlocks = Layer.succeed(NoticeBlocks, {
  blocks: () => Effect.sync(() => templateBlocks.message),
});

export interface Enqueued {
  readonly group: string;
  readonly id: string;
  readonly job: AmbientJob;
}

export const queue = {
  enqueued: [] as Enqueued[],
  calls: [] as number[],
  crashNext: false,
  down: false,
};

export const recordedQueue = Layer.succeed(AmbientQueue, {
  enqueue: (jobs) => {
    if (queue.down || queue.crashNext) {
      queue.crashNext = false;
      return Effect.fail(
        new JobQueueError({ reason: "queue unavailable", cause: null })
      );
    }
    return Effect.sync(() => {
      queue.calls.push(jobs.length);
      for (const job of jobs) {
        queue.enqueued.push({
          job,
          group: ambientGroupOf(job),
          id: ambientDedupOf(job, Date.now(), (key) => key).id,
        });
      }
    });
  },
});

export const resetFakes = Effect.sync(() => {
  slack.posted.length = 0;
  slack.failures.length = 0;
  slack.crashAfterPost = false;
  templateBlocks.message = Option.none();
  queue.enqueued.length = 0;
  queue.calls.length = 0;
  queue.crashNext = false;
  queue.down = false;
});

const settledToNotices = Layer.effect(
  RunSettled,
  Effect.map(RunNotices, (notices) => ({ settled: notices.settled }))
);

export const EffectsTestLive = Layer.mergeAll(
  AmbientEffectsLive,
  SentNoticesLive,
  NoticeDeliveryLive,
  TriggerNoticesLive
).pipe(
  Layer.provideMerge(NoticeViewsLive),
  Layer.provideMerge(BrainLinksLive),
  Layer.provideMerge(
    RunStoreLive.pipe(
      Layer.provideMerge(RunWakeLive),
      Layer.provideMerge(settledToNotices),
      Layer.provideMerge(RunNoticesLive)
    )
  ),
  Layer.provideMerge(AmbientNoticesLive),
  Layer.provideMerge(
    Layer.mergeAll(
      LinkStoreLive,
      LabelStoreLive,
      ReceiptStoreLive,
      TriggerStoreLive,
      ChatLaterLive,
      ChatStoreLive,
      ChatAccountsLive,
      ChatPreferencesStoreLive,
      ConnectionsLive.pipe(
        Layer.provide(HarnessesLive),
        Layer.provide(FetchHttpClient.layer)
      ),
      chatSurfaces,
      slackSurfaces,
      noticeBlocks,
      recordedQueue,
      Layer.mock(ObjectRefs, {})
    )
  ),
  Layer.provideMerge(ReminderChangesLive),
  Layer.provideMerge(SealedTablesLive),
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase),
  Layer.provide(
    Layer.setConfigProvider(
      ConfigProvider.fromMap(
        new Map([
          ["AMBIENT_NOTICES_PER_PERSON", "2"],
          ["AGENTS_SCRIPTED_HARNESS", "true"],
        ])
      ).pipe(ConfigProvider.orElse(ConfigProvider.fromEnv))
    )
  )
);

export const team = (slug: string, provider: ChatProviderId = "sandbox") =>
  Effect.gen(function* () {
    const owner = yield* seedOrganization(slug);
    const maya = yield* seedMember(owner.organizationId, `${slug}-maya`);
    const outsider = yield* seedMember(owner.organizationId, `${slug}-out`);
    const accounts = yield* ChatAccounts;
    const workspaceId = yield* accounts.upsertWorkspace({
      organizationId: owner.organizationId,
      provider,
      externalId: x(`T0${slug}`),
      name: slug,
      domain: null,
      iconUrl: null,
      ownAppId: null,
      plan: null,
      status: "live",
    });
    const joined: [Member, string][] = [
      [owner, "U0OWNER"],
      [maya, "U0MAYA"],
    ];
    for (const [member, memberId] of joined) {
      yield* accounts.upsertAccount({
        workspaceId,
        organizationId: owner.organizationId,
        userId: member.userId,
        authAccountId: null,
        memberExternalId: x(memberId),
        scope: null,
      });
    }
    yield* (yield* ChatStore).apply(workspaceId, [
      {
        _tag: "ConversationUpserted",
        conversation: {
          externalId: CHANNEL,
          kind: "channel",
          name: "effects",
          topic: null,
          purpose: null,
          dmMemberId: null,
          shared: "none",
          archived: false,
          readOnly: false,
          postingRestricted: false,
          threadsRestricted: false,
          tabs: [],
          huddle: null,
        },
      },
      ...joined.map(([, memberId]) => ({
        _tag: "MembershipSet" as const,
        conversationId: CHANNEL,
        memberId: x(memberId),
        state: "joined" as const,
        at: new Date(0),
      })),
      {
        _tag: "MessageUpserted",
        conversationId: CHANNEL,
        message: {
          id: x("1.000100"),
          sentAt: new Date(),
          author: { _tag: "Member", memberId: x("U0OWNER") },
          kind: "message",
          system: null,
          content: {
            blocks: [
              {
                _tag: "Section",
                inlines: [{ _tag: "Text", text: "export hangs again" }],
              },
            ],
          },
          attachments: [],
          thread: null,
          editedAt: null,
          restricted: null,
          fileIds: [],
        },
      },
    ]);
    const [row] = yield* Effect.flatMap(Database, (db) =>
      Effect.promise(() =>
        db
          .select({ id: chatConversation.id })
          .from(chatConversation)
          .where(eq(chatConversation.workspaceId, workspaceId))
      )
    );
    const conversationId = row?.id as ConversationId;
    return {
      owner,
      maya,
      outsider,
      workspaceId,
      message: { conversationId, messageId: x("1.000100") },
    };
  });

export const tagOf = <A, E extends { readonly _tag: string }, R>(
  effect: Effect.Effect<A, E, R>
) => Effect.map(Effect.flip(effect), (error) => error._tag);

export const step = (stepKey: string) => ({ stepKey });
