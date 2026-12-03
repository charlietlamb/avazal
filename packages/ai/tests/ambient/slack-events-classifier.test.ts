import { describe, expect, test } from "bun:test";
import { prefilter } from "@avazal/ambient/domain/triggers/match";
import {
  AmbientLabels,
  type LabelInput,
} from "@avazal/ambient/services/labels";
import { BillingOff } from "@avazal/billing/ports/billing";
import type { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import type {
  SlackEvent,
  Trigger,
} from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { Effect, Layer, Option } from "effect";
import type {
  ClassifyChatJob,
  ClassifyReactionJob,
} from "../../src/domain/jobs";
import {
  type ChatArrival,
  ChatArrivals,
} from "../../src/repositories/ambient/chat-arrivals";
import {
  AmbientClassifier,
  AmbientClassifierLive,
} from "../../src/services/ambient/ambient-classifier";
import { makeJevMemory } from "../../src/services/jev/jev-memory";

const ORG = "org_events";
const OWNER = "user_owner";
const OTHER = "user_other";
const CONVERSATION = ConversationId.make("chcv_events");
const MESSAGE = ExternalId.make("1700000000.000100");
const REACTOR = ExternalId.make("U0REACTOR");

const trigger = (
  id: string,
  events: readonly [SlackEvent, ...SlackEvent[]] | undefined,
  overrides: Partial<Trigger> & { readonly fitsPrompt?: boolean } = {}
): Trigger => {
  const { fitsPrompt = false, ...rest } = overrides;
  return {
    id: id as TriggerId,
    name: id,
    scope: "personal",
    ownerId: OWNER,
    when: {
      sources: [
        {
          _tag: "Message",
          events: events === undefined ? ANY : { _tag: "Only", values: events },
          conditions: [],
        },
      ],
      fitsPrompt,
    },
    routes: [{ _tag: "Thread", mode: "draft" }],
    agent: {
      _tag: "Connected",
      connectionId: "acred_a" as AgentConnectionId,
      targetId: null,
    },
    prompt: "Check it",
    enabled: true,
    paused: null,
    lastRunAt: null,
    sensitivity: "standard",
    suggested: false,
    ...rest,
  };
};

const arrival = (overrides: Partial<ChatArrival> = {}): ChatArrival => ({
  author: { memberId: "U0AUTHOR", kind: "teammate", orgId: null, groupIds: [] },
  edited: false,
  files: false,
  mentioned: [],
  ownApp: false,
  place: {
    conversationId: CONVERSATION,
    kind: "channel",
    direct: false,
    shared: false,
  },
  sentAt: new Date(),
  text: "can someone look at the failing deploy today?",
  threadId: MESSAGE,
  urls: [],
  ...overrides,
});

const ARRIVED: ClassifyChatJob = {
  _tag: "ClassifyChat",
  organizationId: ORG,
  conversationId: CONVERSATION,
  messageId: MESSAGE,
};

const REACTED: ClassifyReactionJob = {
  _tag: "ClassifyReaction",
  organizationId: ORG,
  conversationId: CONVERSATION,
  messageId: MESSAGE,
  memberId: REACTOR,
};

interface World {
  readonly arrival?: ChatArrival;
  readonly reactor?: ChatArrival["author"];
  readonly triggers: readonly Trigger[];
}

const run = (world: World) => {
  const jev = makeJevMemory(() => ({}));
  const recorded: LabelInput[] = [];
  const reacted: LabelInput[] = [];
  const arrivals = Layer.succeed(
    ChatArrivals,
    ChatArrivals.of({
      load: () => Effect.succeed(Option.fromNullable(world.arrival)),
      reactor: () => Effect.succeed(Option.fromNullable(world.reactor)),
    })
  );
  const labels = Layer.succeed(
    AmbientLabels,
    AmbientLabels.of({
      candidates: (_organizationId, facts) =>
        Effect.succeed({
          triggers: prefilter(world.triggers, facts),
          topics: [],
          prompts: [],
        }),
      items: () => Effect.succeed([]),
      react: (input) =>
        Effect.sync(() => {
          reacted.push(input);
        }).pipe(Effect.as([])),
      record: (input) =>
        Effect.sync(() => {
          recorded.push(input);
        }).pipe(Effect.as([])),
      seen: () => Effect.succeed("new"),
      shadow: () => Effect.succeed([]),
      stored: () => Effect.succeed(Option.none()),
    })
  );
  const layer = AmbientClassifierLive.pipe(
    Layer.provide(Layer.mergeAll(arrivals, labels, jev.layer, BillingOff))
  );
  const execute = <A>(
    use: (
      classifier: typeof AmbientClassifier.Service
    ) => Effect.Effect<A, unknown>
  ) =>
    Effect.flatMap(AmbientClassifier, use).pipe(
      Effect.provide(layer),
      Effect.runPromise
    );
  return { execute, jev, reacted, recorded };
};

const candidateIds = (inputs: readonly LabelInput[]) =>
  inputs.flatMap(({ candidates }) =>
    candidates.triggers.map(({ id }) => String(id))
  );

describe("slack event facts on arrival", () => {
  test("a top-level message reaches message triggers and not reply or reaction triggers", async () => {
    const { execute, recorded } = run({
      arrival: arrival(),
      triggers: [
        trigger("trg_message", ["message"]),
        trigger("trg_reply", ["reply"]),
        trigger("trg_reaction", ["reaction"]),
        trigger("trg_any", undefined),
      ],
    });
    await execute((classifier) => classifier.classifyAttempt(ARRIVED, 1));
    expect(candidateIds(recorded)).toEqual(["trg_message", "trg_any"]);
  });

  test("a thread reply reaches reply triggers and not message triggers", async () => {
    const { execute, recorded } = run({
      arrival: arrival({ threadId: ExternalId.make("1700000000.000001") }),
      triggers: [
        trigger("trg_message", ["message"]),
        trigger("trg_reply", ["reply"]),
      ],
    });
    await execute((classifier) => classifier.classifyAttempt(ARRIVED, 1));
    expect(candidateIds(recorded)).toEqual(["trg_reply"]);
  });

  test("a direct message reaches direct triggers", async () => {
    const { execute, recorded } = run({
      arrival: arrival({
        place: {
          conversationId: CONVERSATION,
          kind: "dm",
          direct: true,
          shared: false,
        },
      }),
      triggers: [
        trigger("trg_direct", ["direct"]),
        trigger("trg_file", ["file"]),
      ],
    });
    await execute((classifier) => classifier.classifyAttempt(ARRIVED, 1));
    expect(candidateIds(recorded)).toEqual(["trg_direct"]);
  });

  test("a message with files reaches file triggers", async () => {
    const { execute, recorded } = run({
      arrival: arrival({ files: true }),
      triggers: [
        trigger("trg_file", ["file"]),
        trigger("trg_direct", ["direct"]),
      ],
    });
    await execute((classifier) => classifier.classifyAttempt(ARRIVED, 1));
    expect(candidateIds(recorded)).toEqual(["trg_file"]);
  });

  test("a mention reaches only the mentioned member's mention trigger", async () => {
    const { execute, recorded } = run({
      arrival: arrival({ mentioned: [OWNER] }),
      triggers: [
        trigger("trg_mine", ["mention"]),
        trigger("trg_theirs", ["mention"], { ownerId: OTHER }),
      ],
    });
    await execute((classifier) => classifier.classifyAttempt(ARRIVED, 1));
    expect(candidateIds(recorded)).toEqual(["trg_mine"]);
  });

  test("a message that mentions nobody reaches no mention trigger", async () => {
    const { execute, recorded } = run({
      arrival: arrival(),
      triggers: [trigger("trg_mine", ["mention"])],
    });
    await execute((classifier) => classifier.classifyAttempt(ARRIVED, 1));
    expect(candidateIds(recorded)).toEqual([]);
  });
});

describe("reaction added", () => {
  const reactor = {
    memberId: REACTOR,
    kind: "teammate",
    orgId: null,
    groupIds: [],
  } as const;

  test("reaches reaction triggers only, never Any message triggers", async () => {
    const { execute, reacted } = run({
      arrival: arrival(),
      reactor,
      triggers: [
        trigger("trg_reaction", ["reaction"]),
        trigger("trg_any", undefined),
        trigger("trg_message", ["message"]),
      ],
    });
    await execute((classifier) => classifier.reactAttempt(REACTED, 1));
    expect(candidateIds(reacted)).toEqual(["trg_reaction"]);
  });

  test("an ineligible reactor (guest, external, bot, own bot) evaluates nothing", async () => {
    const { execute, jev, reacted } = run({
      arrival: arrival(),
      triggers: [trigger("trg_reaction", ["reaction"])],
    });
    const result = await execute((classifier) =>
      classifier.reactAttempt(REACTED, 1)
    );
    expect(result).toBe("skipped");
    expect(reacted).toEqual([]);
    expect(jev.calls()).toEqual([]);
  });

  test("a reaction to a deleted message evaluates nothing", async () => {
    const { execute, reacted } = run({
      reactor,
      triggers: [trigger("trg_reaction", ["reaction"])],
    });
    expect(
      await execute((classifier) => classifier.reactAttempt(REACTED, 1))
    ).toBe("skipped");
    expect(reacted).toEqual([]);
  });

  test("skips Jev unless a matching trigger fits the prompt", async () => {
    const plain = run({
      arrival: arrival(),
      reactor,
      triggers: [trigger("trg_plain", ["reaction"])],
    });
    await plain.execute((classifier) => classifier.reactAttempt(REACTED, 1));
    expect(plain.jev.calls()).toEqual([]);
    expect(plain.reacted).toHaveLength(1);
    expect(plain.reacted[0]?.label.source).toBe("fallback");

    const gated = run({
      arrival: arrival(),
      reactor,
      triggers: [trigger("trg_gated", ["reaction"], { fitsPrompt: true })],
    });
    await gated.execute((classifier) => classifier.reactAttempt(REACTED, 1));
    expect(gated.jev.calls()).toHaveLength(1);
    expect(gated.reacted[0]?.label.source).toBe("jev");
  });

  test("never records a new label for the message", async () => {
    const { execute, recorded } = run({
      arrival: arrival(),
      reactor,
      triggers: [trigger("trg_gated", ["reaction"], { fitsPrompt: true })],
    });
    await execute((classifier) => classifier.reactAttempt(REACTED, 1));
    expect(recorded).toEqual([]);
  });
});
