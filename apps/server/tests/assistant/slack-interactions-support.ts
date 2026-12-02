import type {
  DescribeInDm,
  RunAssistantCall,
} from "@avazal/ambient/domain/jobs";
import { AmbientQueue } from "@avazal/ambient/ports/ambient-queue";
import {
  type DraftEdit,
  DraftEdits,
} from "@avazal/ambient/services/assistant/draft-edit";
import { Membership } from "@avazal/auth/membership/membership";
import { InvalidSignature } from "@avazal/chat/domain/errors";
import type { IngestRequest } from "@avazal/chat/ports/chat-provider-types";
import { SlackSurfaces } from "@avazal/chat/ports/slack-surfaces";
import { SlackActors } from "@avazal/chat/repositories/accounts/slack-actors";
import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import {
  toAccountId,
  toConversationId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import {
  Member,
  MemberId,
  OrganizationId,
  UserId,
} from "@avazal/schema/principal";
import { ViewId } from "@avazal/schema/slack/ids";
import type { BotMessage } from "@avazal/schema/slack/messages";
import type { ModalView } from "@avazal/schema/slack/views";
import { isValidSignature, signBody } from "@avazal/slack/auth/signature";
import { Clock, Duration, Effect, Layer, Option, Ref } from "effect";

import {
  AssistantIntentsLive,
  AssistantPicks,
} from "../../src/assistant/assistant-intents";
import {
  SlackInteractions,
  SlackInteractionsLive,
} from "../../src/assistant/slack-interactions";
import { WorkspaceFeatures } from "../../src/workspace-features/workspace-features";

const SECRET = "test-signing-secret";
export const TEAM = "T0ACME";
export const ALICE = "U0ALICE";
export const BOB = "U0BOB";
const WORKSPACE = toWorkspaceId("chws_acme");
const SUPPORT = toConversationId("chcv_support");

const ORG = "org_acme";

const memberOf = (userId: string) =>
  Member.make({
    userId: UserId.make(userId),
    organizationId: OrganizationId.make(ORG),
    memberId: MemberId.make(`mem_${userId}`),
    role: "member",
  });

export const ALICE_MEMBER = memberOf("usr_alice");
export const BOB_MEMBER = memberOf("usr_bob");

const MEMBERS = new Map([
  [ALICE, ALICE_MEMBER],
  [BOB, BOB_MEMBER],
]);

export interface Recorder {
  readonly describes: Ref.Ref<readonly DescribeInDm[]>;
  readonly jobs: Ref.Ref<readonly RunAssistantCall[]>;
  readonly lookups: Ref.Ref<readonly string[]>;
  readonly modals: Ref.Ref<readonly ModalView[]>;
  readonly updates: Ref.Ref<readonly BotMessage[]>;
}

export interface Options {
  readonly assistant?: boolean;
  readonly assistantUserId?: UserId;
  readonly duplicateActor?: boolean;
  readonly edit?: { readonly owner: Member; readonly edit: DraftEdit };
  readonly openDelay?: Duration.DurationInput;
}

const fakeIngest = Layer.succeed(
  ChatIngest,
  ChatIngest.of({
    accept: () => Effect.dieMessage("accept is not used by interactions"),
    fetchReplies: () => Effect.void,
    followUps: () => Effect.void,
    processPersisted: () => Effect.void,
    processSealed: () => Effect.void,
    receive: () => Effect.dieMessage("receive is not used by interactions"),
    verify: (_, request) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        isValidSignature(
          SECRET,
          {
            rawBody: request.rawBody,
            signature: request.headers["x-slack-signature"],
            timestamp: request.headers["x-slack-request-timestamp"],
          },
          now
        )
          ? Effect.void
          : Effect.fail(new InvalidSignature())
      ),
  })
);

const fakes = (recorder: Recorder, options: Options) =>
  Layer.mergeAll(
    fakeIngest,
    Layer.succeed(
      SlackActors,
      SlackActors.of({
        resolve: (team, user) =>
          Effect.as(
            Ref.update(recorder.lookups, (list) => [...list, `actor:${team}`]),
            Option.match(Option.fromNullable(MEMBERS.get(user)), {
              onNone: () => [],
              onSome: (member) => {
                const actor = {
                  accountId: toAccountId(`chac_${user}`),
                  organizationId: ORG,
                  userId: member.userId,
                  workspaceId: WORKSPACE,
                };
                if (team !== TEAM) {
                  return [];
                }
                return options.duplicateActor
                  ? [
                      actor,
                      { ...actor, accountId: toAccountId(`chac_${user}_2`) },
                    ]
                  : [actor];
              },
            })
          ),
        conversation: (workspaceId, channel) =>
          Effect.succeed(
            workspaceId === WORKSPACE && channel === "C0SUPPORT"
              ? Option.some(SUPPORT)
              : Option.none()
          ),
      })
    ),
    Layer.succeed(
      Membership,
      Membership.of({
        lookup: (userId) =>
          Effect.as(
            Ref.update(recorder.lookups, (list) => [
              ...list,
              `member:${userId}`,
            ]),
            Option.fromNullable(
              [...MEMBERS.values()].find((member) => member.userId === userId)
            )
          ),
        resolve: () => Effect.succeed(Option.none()),
      })
    ),
    Layer.succeed(
      WorkspaceFeatures,
      WorkspaceFeatures.of({
        current: () => Effect.dieMessage("current is not used"),
        enabled: (_, __, userId) =>
          Effect.succeed(
            options.assistantUserId === undefined
              ? (options.assistant ?? true)
              : userId === options.assistantUserId
          ),
        require: () => Effect.void,
      })
    ),
    Layer.succeed(
      AmbientQueue,
      AmbientQueue.of({
        enqueue: (jobs) =>
          Effect.zipRight(
            Ref.update(recorder.jobs, (list) => [
              ...list,
              ...jobs.flatMap((job) =>
                job._tag === "RunAssistantCall" ? [job] : []
              ),
            ]),
            Ref.update(recorder.describes, (list) => [
              ...list,
              ...jobs.flatMap((job) =>
                job._tag === "DescribeInDm" ? [job] : []
              ),
            ])
          ),
      })
    ),
    Layer.succeed(
      SlackSurfaces,
      SlackSurfaces.of({
        publishHome: () => Effect.void,
        openModal: (_, __, view) =>
          Effect.sleep(options.openDelay ?? Duration.zero).pipe(
            Effect.zipRight(
              Ref.update(recorder.modals, (list) => [...list, view])
            ),
            Effect.as(ViewId.make("V0MODAL"))
          ),
        updateModal: (_, __, view) =>
          Ref.update(recorder.modals, (list) => [...list, view]),
        postBlocks: () => Effect.dieMessage("postBlocks is not used"),
        updateBlocks: (_, message) =>
          Ref.update(recorder.updates, (list) => [...list, message]),
        unfurl: () => Effect.void,
      })
    ),
    Layer.succeed(AssistantPicks, {
      forAsk: () => Effect.succeed({ agents: [], issues: [], ships: [] }),
    }),
    Layer.succeed(DraftEdits, {
      forEdit: (member, draftId) =>
        Effect.succeed(
          Option.fromNullable(options.edit).pipe(
            Option.filter(
              ({ owner, edit }) =>
                owner.memberId === member.memberId && edit.draftId === draftId
            ),
            Option.map(({ edit }) => edit)
          )
        ),
    })
  );

export const interactionsWith = (options: Options = {}) =>
  Effect.gen(function* () {
    const recorder: Recorder = {
      describes: yield* Ref.make<readonly DescribeInDm[]>([]),
      jobs: yield* Ref.make<readonly RunAssistantCall[]>([]),
      updates: yield* Ref.make<readonly BotMessage[]>([]),
      modals: yield* Ref.make<readonly ModalView[]>([]),
      lookups: yield* Ref.make<readonly string[]>([]),
    };
    const interactions = yield* SlackInteractions.pipe(
      Effect.provide(
        SlackInteractionsLive.pipe(
          Layer.provide(AssistantIntentsLive),
          Layer.provide(fakes(recorder, options))
        )
      )
    );
    return { interactions, ...recorder };
  });

export const signed = (payload: unknown, secret = SECRET) =>
  Effect.map(Clock.currentTimeMillis, (now): IngestRequest => {
    const rawBody = new URLSearchParams({
      payload: JSON.stringify(payload),
    }).toString();
    const timestamp = String(Math.floor(now / 1000));
    return {
      headers: {
        "x-slack-request-timestamp": timestamp,
        "x-slack-signature": signBody(secret, timestamp, rawBody),
      },
      rawBody,
    };
  });

export const callValue = (tool: string, input: Record<string, unknown>) =>
  JSON.stringify({ _tag: "Call", action: { tool, input } });

export const CLICK_TS = "1764319300.000200";

export const blockAction = (
  action: {
    readonly blockId: string;
    readonly value: string;
    readonly type?: string;
  },
  user = ALICE,
  team = TEAM
) => ({
  type: "block_actions",
  user: { id: user },
  team: { id: team },
  trigger_id: "13345224609.738474920.8088930838d88f008e0",
  actions: [
    {
      type: action.type ?? "button",
      action_id: "Call.1",
      action_ts: CLICK_TS,
      block_id: action.blockId,
      ...(action.type === "overflow"
        ? { selected_option: { value: action.value } }
        : { value: action.value }),
    },
  ],
});
