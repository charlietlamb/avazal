import { expect } from "bun:test";
import {
  Connections,
  ConnectionsLive,
} from "@avazal/agents/repositories/connections";
import { HarnessesLive } from "@avazal/agents/services/harnesses";
import { TriggerStore } from "@avazal/ambient/repositories/trigger-store";
import { seedMember, seedOrganization } from "@avazal/db/testing/fixtures";
import type { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import {
  type TriggerDraft,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { AssistantIntent } from "@avazal/schema/assistant/intent";
import type { Member } from "@avazal/schema/principal";
import { renderTurnOn } from "@avazal/slack/render/turn-on";
import { it } from "@avazal/testing/effect-test";
import { FetchHttpClient, HttpServerResponse } from "@effect/platform";
import { ConfigProvider, Effect, Either, Layer, Option, Schema } from "effect";
import { makePersonCalls } from "../../src/public/public-api";
import { ChatApiHarness } from "../chat/chat-read-harness";

const ScriptedKeysLive = ConnectionsLive.pipe(
  Layer.provide(
    HarnessesLive.pipe(
      Layer.provide(
        Layer.setConfigProvider(
          ConfigProvider.fromJson({ AGENTS_SCRIPTED_HARNESS: true })
        )
      )
    )
  ),
  Layer.provide(FetchHttpClient.layer)
);

const sharedKey = (owner: Member) =>
  Effect.flatMap(Connections, (keys) =>
    keys.connect(owner, {
      _tag: "PasteKey",
      key: "fake_e2e_key_1234",
      shared: true,
    })
  ).pipe(
    Effect.orDie,
    Effect.map(({ id }) => id),
    Effect.provide(ScriptedKeysLive)
  );

const draftFor = (connectionId: AgentConnectionId): TriggerDraft => ({
  name: "Monday digest",
  scope: "team",
  when: whenOf({ _tag: "Schedule", days: ["monday"], at: "08:00", reads: [] }),
  agent: { _tag: "Connected", connectionId, targetId: "demo" },
  prompt: "Summarise last week.",
});

const turnOnAction = (triggerId: TriggerId) => {
  const { blocks } = renderTurnOn(
    {
      agentName: "Claude Code",
      trigger: {
        id: triggerId,
        name: "Monday digest",
        sentence: "Every Monday",
      },
    },
    { web: "https://avazal.com" }
  );
  const value = blocks
    .flatMap((block) => (block.type === "actions" ? block.elements : []))
    .find((element) => element.action_id === "Call:turn-on");
  const intent = Schema.decodeUnknownSync(Schema.parseJson(AssistantIntent))(
    value?.type === "button" ? value.value : undefined
  );
  if (intent._tag !== "Call") {
    throw new Error("Turn on is not a Call");
  }
  return intent.action;
};

const agentOf = (member: Member): Member => ({
  ...member,
  agent: {
    agentId: "agt_rule_writer" as never,
    credential: "api_key",
    name: "Claude Code",
    scopes: [],
  },
});

const offRule = (slug: string) =>
  Effect.gen(function* () {
    const owner = yield* seedOrganization(`${slug}-a`);
    const member = yield* seedMember(owner.organizationId, `${slug}-b`);
    const store = yield* TriggerStore;
    const draft = draftFor(yield* sharedKey(owner));
    const saved = yield* store.insert(agentOf(owner), draft, false);
    const calls = yield* makePersonCalls(
      Effect.succeed(HttpServerResponse.text("dashboard down", { status: 503 }))
    );
    const enabled = Effect.map(store.visible(owner, saved.id), (found) =>
      Option.map(found, (rule) => rule.enabled)
    );
    return { calls, enabled, member, owner, action: turnOnAction(saved.id) };
  });

const failedStatus = (result: Either.Either<unknown, unknown>) =>
  Either.isLeft(result)
    ? (result.left as { readonly status?: number }).status
    : undefined;

it.live(ChatApiHarness, 120_000)("Turn on from Slack", (it) => {
  it.effect("AK-09 the owner's Turn on click turns the rule on", () =>
    Effect.gen(function* () {
      const { action, calls, enabled, owner } = yield* offRule("turn-on-owner");
      expect(yield* enabled).toEqual(Option.some(false));

      yield* calls.call(owner, action);

      expect(yield* enabled).toEqual(Option.some(true));
    }).pipe(Effect.scoped)
  );

  it.effect(
    "AK-09 a Turn on click by someone who can't manage the rule is Forbidden and the rule stays off",
    () =>
      Effect.gen(function* () {
        const { action, calls, enabled, member } =
          yield* offRule("turn-on-member");

        const result = yield* Effect.either(calls.call(member, action));

        expect(failedStatus(result)).toBe(403);
        expect(yield* enabled).toEqual(Option.some(false));
      }).pipe(Effect.scoped)
  );

  it.effect(
    "AK-09 an agent can't take the person's Turn on path, even as the owner",
    () =>
      Effect.gen(function* () {
        const { action, calls, enabled, owner } =
          yield* offRule("turn-on-agent");

        const result = yield* Effect.either(calls.call(agentOf(owner), action));

        expect(failedStatus(result)).toBe(403);
        expect(yield* enabled).toEqual(Option.some(false));
      }).pipe(Effect.scoped)
  );
});
