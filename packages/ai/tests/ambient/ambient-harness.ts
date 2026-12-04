import {
  Connections,
  ConnectionsLive,
} from "@avazal/agents/repositories/connections";
import { HarnessesLive } from "@avazal/agents/services/harnesses";
import { IssueTeams } from "@avazal/ambient/ports/issue-teams";
import { LabelStoreLive } from "@avazal/ambient/repositories/label-store";
import { LinkStoreLive } from "@avazal/ambient/repositories/link-store";
import {
  TriggerStore,
  TriggerStoreLive,
} from "@avazal/ambient/repositories/trigger-store";
import { BrainLinksLive } from "@avazal/ambient/services/brain-links";
import {
  type TriggerMatch,
  TriggerMatches,
} from "@avazal/ambient/services/trigger-matches";
import { BillingOff } from "@avazal/billing/ports/billing";
import type { ChatChange } from "@avazal/chat/domain/changes";
import {
  ChatAccounts,
  ChatAccountsLive,
} from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatStore, ChatStoreLive } from "@avazal/chat/repositories/chat-store";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { chatConversation } from "@avazal/db/schema";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import {
  type TriggerCondition,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import {
  ChatWorkspaceId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { type RefKey, refKey } from "@avazal/schema/refs/object-ref";
import { ObjectRefs } from "@avazal/schema/refs/object-refs";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { FetchHttpClient } from "@effect/platform";
import { eq } from "drizzle-orm";
import { ConfigProvider, Duration, Effect, Layer } from "effect";
import { AmbientAiLive } from "../../src/services/ambient/ambient-live";
import { makeJevMemory } from "../../src/services/jev/jev-memory";

type Script = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

let script: Script = {};

export const scriptJev = (next: Script) => {
  script = next;
};

const JEV_LATENCY = Duration.millis(40);

export const jev = makeJevMemory((request) => {
  const { message } = request.state as {
    message: string | { text: string };
  };
  const text = typeof message === "string" ? message : message.text;
  return (script[text] ?? {}) as never;
}, JEV_LATENCY);

const matched: TriggerMatch[] = [];

export const takeMatches = Effect.sync(() => matched.splice(0));

const RecordedMatches = Layer.succeed(
  TriggerMatches,
  TriggerMatches.of({
    onMatch: (input) =>
      Effect.sync(() => {
        matched.push(input);
      }),
  })
);

export const AmbientHarness = AmbientAiLive.pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      ChatStoreLive,
      ChatAccountsLive,
      TriggerStoreLive,
      ConnectionsLive.pipe(
        Layer.provide(HarnessesLive),
        Layer.provide(FetchHttpClient.layer)
      ),
      BillingOff,
      RecordedMatches,
      jev.layer
    )
  ),
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase),
  Layer.provide(
    Layer.setConfigProvider(
      ConfigProvider.fromMap(
        new Map([["AGENTS_SCRIPTED_HARNESS", "true"]])
      ).pipe(ConfigProvider.orElse(ConfigProvider.fromEnv))
    )
  )
);

export const LINEAR_WORKSPACE = "acme";
export const HIDDEN_ISSUE = "ENG-999";

const visibleSummaries = Layer.mock(ObjectRefs, {
  summaries: (_viewer, refs) =>
    Effect.succeed(
      new Map(
        refs
          .filter(
            (ref) =>
              !(ref._tag === "LinearIssue" && ref.identifier === HIDDEN_ISSUE)
          )
          .map((ref): [RefKey, ObjectSummary] => [
            refKey(ref),
            {
              _tag: "Person",
              url: `https://avazal.test/${refKey(ref)}`,
              title: refKey(ref),
              workspaceId: ChatWorkspaceId.make("chws_brain"),
              memberId: x("U0SEEN"),
            },
          ])
      )
    ),
});

export const BrainHarness = BrainLinksLive.pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      LinkStoreLive,
      LabelStoreLive,
      visibleSummaries,
      Layer.succeed(
        IssueTeams,
        IssueTeams.of({
          of: () =>
            Effect.succeedSome({
              workspace: LINEAR_WORKSPACE,
              keys: new Set(["ENG"]),
            }),
        })
      )
    )
  ),
  Layer.provideMerge(AmbientHarness)
);

const x = (value: string) => ExternalId.make(value);

const CHANNEL = x("C0SUPPORT");
const AUTHOR = x("U0PRIYA");

const channel: ChatChange = {
  _tag: "ConversationUpserted",
  conversation: {
    externalId: CHANNEL,
    kind: "channel",
    name: "support",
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
};

interface Workspace {
  readonly admin: Member;
  readonly conversationId: ConversationId;
  readonly post: (
    id: string,
    text: string,
    options?: {
      readonly sentAt?: Date;
      readonly app?: { readonly id: string; readonly memberId?: string };
      readonly editedAt?: Date;
      readonly threadRoot?: string;
    }
  ) => Effect.Effect<ExternalId>;
}

export const workspace = (slug: string, ownAppId: string | null = null) =>
  Effect.gen(function* () {
    const admin = yield* seedOrganization(slug);
    const workspaceId = yield* (yield* ChatAccounts).upsertWorkspace({
      organizationId: admin.organizationId,
      provider: "sandbox",
      externalId: x(`T0${slug}`),
      name: slug,
      domain: null,
      iconUrl: null,
      ownAppId: ownAppId === null ? null : x(ownAppId),
      plan: null,
      status: "live",
    });
    const store = yield* ChatStore;
    yield* store.apply(workspaceId, [channel]);
    const [row] = yield* Effect.flatMap(Database, (db) =>
      Effect.promise(() =>
        db
          .select({ id: chatConversation.id })
          .from(chatConversation)
          .where(eq(chatConversation.workspaceId, workspaceId))
      )
    );
    const post: Workspace["post"] = (id, text, options = {}) =>
      Effect.as(
        store.apply(workspaceId, [
          {
            _tag: "MessageUpserted",
            conversationId: CHANNEL,
            message: {
              id: x(id),
              sentAt: options.sentAt ?? new Date(),
              author: options.app
                ? {
                    _tag: "App",
                    appId: x(options.app.id),
                    name: "Bot",
                    iconUrl: null,
                    iconEmoji: null,
                    memberId:
                      options.app.memberId === undefined
                        ? null
                        : x(options.app.memberId),
                  }
                : { _tag: "Member", memberId: AUTHOR },
              kind: "message",
              system: null,
              content: {
                blocks: [
                  { _tag: "Section", inlines: [{ _tag: "Text", text }] },
                ],
              },
              attachments: [],
              thread:
                options.threadRoot === undefined
                  ? null
                  : {
                      rootId: x(options.threadRoot),
                      replyCount: 0,
                      replyMemberIds: [],
                      latestReplyAt: null,
                      broadcast: false,
                      locked: false,
                    },
              editedAt: options.editedAt ?? null,
              restricted: null,
              fileIds: [],
            },
          },
        ]),
        x(id)
      );
    return {
      admin,
      conversationId: row?.id as ConversationId,
      post,
    } satisfies Workspace;
  });

export const addTrigger = (
  admin: Member,
  when: readonly [TriggerCondition, ...TriggerCondition[]],
  enabled = true
) =>
  Effect.gen(function* () {
    const key = yield* (yield* Connections).connect(admin, {
      _tag: "PasteKey",
      key: "fake_secret_value_123",
      shared: true,
    });
    const store = yield* TriggerStore;
    const created = yield* store.insert(admin, {
      name: "Checkout bugs",
      scope: "team",
      when: whenOf({ _tag: "Message", events: ANY, conditions: when }),
      agent: { _tag: "Connected", connectionId: key.id, targetId: "demo" },
      prompt: "Find the cause.",
    });
    return enabled
      ? created
      : yield* Effect.flatten(
          store.setEnabled(admin.organizationId, created.id, false)
        ).pipe(Effect.orDie);
  });
