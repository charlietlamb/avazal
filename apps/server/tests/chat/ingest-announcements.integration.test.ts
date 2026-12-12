import { expect } from "bun:test";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { AgentThreads } from "@avazal/chat/repositories/agents/agent-threads";
import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import { IdentityWakes } from "@avazal/chat-sync/services/surfaces/identity-wakes";
import { Database } from "@avazal/db/client";
import { agentRun } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { CONNECTIONS_PATH } from "@avazal/schema/agents/connections/connections-api";
import { AgentIdentityId } from "@avazal/schema/agents/identity";
import { IDENTITIES_PATH } from "@avazal/schema/agents/identity-api";
import { RUNS_PATH } from "@avazal/schema/agents/runs/runs-api";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { ConfigProvider, Effect, Layer } from "effect";
import { ChatApiHarness } from "./chat-read-harness";
import {
  connectSlack,
  connectWithChannel,
  json,
  SLACK,
} from "./chat-write-harness";

const AGENT = "U0CLAUDE";
const SESSION_URL = "https://claude.ai/code/session_inline1";

const richText = (...elements: readonly object[]) => [
  {
    type: "rich_text",
    block_id: "b0",
    elements: [{ type: "rich_text_section", elements }],
  },
];

const runUrlsOf = (organizationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* Effect.promise(() =>
      db
        .select({ url: agentRun.externalUrl })
        .from(agentRun)
        .where(eq(agentRun.organizationId, organizationId))
    );
    return rows.map((row) => row.url);
  });

const ScriptedChatApi = ChatApiHarness.pipe(
  Layer.provide(
    Layer.setConfigProvider(
      ConfigProvider.fromMap(
        new Map([["AGENTS_SCRIPTED_HARNESS", "true"]])
      ).pipe(ConfigProvider.orElse(ConfigProvider.fromEnv))
    )
  )
);

it.live(ScriptedChatApi, 120_000)("ingest announcements", (it) => {
  it.effect("an app's thread reply is announced on the inline path", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const { organizationId, memberId } = yield* connectSlack("announce");
      yield* fake.addUser({
        id: AGENT,
        name: "claude",
        realName: "Claude",
        isBot: true,
      });
      yield* fake.join({ channel: SLACK.general, user: AGENT });
      yield* fake.setAutoEvents(false);
      const asked = yield* fake.post({
        channel: SLACK.general,
        user: memberId,
        text: "fix the flaky login test",
        blocks: richText(
          { type: "user", user_id: AGENT },
          { type: "text", text: " fix the flaky login test" }
        ),
      });
      const answered = yield* fake.reply({
        channel: SLACK.general,
        user: AGENT,
        threadTs: asked.ts,
        text: SESSION_URL,
        blocks: richText({ type: "link", url: SESSION_URL }),
        extra: {
          bot_id: "B0CLAUDE",
          app_id: "A0CLAUDE",
          bot_profile: {
            id: "B0CLAUDE",
            name: "Claude",
            icons: {},
            deleted: false,
          },
        },
      });
      const ingest = yield* ChatIngest;
      yield* Effect.forEach(
        [asked.envelope, answered.envelope],
        (envelope) =>
          ingest.receive(
            SLACK_PROVIDER_ID,
            { headers: {}, rawBody: JSON.stringify(envelope) },
            { trusted: true }
          ),
        { discard: true }
      );

      expect(yield* runUrlsOf(organizationId)).toEqual([SESSION_URL]);
    }).pipe(Effect.scoped)
  );
  it.effect("forwards native Slack replies only to the bound run", () =>
    Effect.gen(function* () {
      const { call, channel, conversationId, memberId, organizationId } =
        yield* connectWithChannel("announce-followup");
      const slack = yield* SlackFake;
      const ingest = yield* ChatIngest;
      const wakes = yield* IdentityWakes;
      const store = yield* RunStore;
      const db = yield* Database;
      const threads = yield* AgentThreads;
      const receive = (envelope: unknown) =>
        ingest
          .receive(
            SLACK_PROVIDER_ID,
            { headers: {}, rawBody: JSON.stringify(envelope) },
            { trusted: true }
          )
          .pipe(Effect.provideService(IdentityWakes, wakes));

      const connected = yield* call(
        CONNECTIONS_PATH,
        json("POST", {
          _tag: "PasteKey",
          key: "fake_secret_value_123",
          shared: false,
        })
      );
      expect(connected.status).toBe(201);
      const connectionId = connected.body.id as string;
      const identity = yield* call(
        IDENTITIES_PATH,
        json("POST", {
          name: "Thread helper",
          handle: "thread-helper",
          instructions: "",
          permissions: ["messages:read", "messages:write"],
          reach: { _tag: "Channels", conversationIds: [conversationId] },
          audience: "owner",
          fronts: { _tag: "Connection", connectionId },
        })
      );
      expect(identity.status).toBe(201);
      const app = "U0SCRIPTED";
      const url = "https://agents.avazal.test/runs/slack-followup";
      yield* slack.addUser({
        id: app,
        name: "scripted",
        realName: "Scripted",
        isBot: true,
      });
      yield* slack.join({ channel, user: app });
      yield* slack.setAutoEvents(false);
      const root = yield* slack.post({
        channel,
        user: memberId,
        text: "Check the readme",
        blocks: richText(
          { type: "user", user_id: app },
          { type: "text", text: " Check the readme" }
        ),
      });
      const answer = yield* slack.reply({
        channel,
        user: app,
        threadTs: root.ts,
        text: url,
        blocks: richText({ type: "link", url }),
        extra: { bot_id: "B0SCRIPTED", app_id: "A0SCRIPTED" },
      });
      yield* receive(root.envelope);
      yield* receive(answer.envelope);
      const [adopted] = yield* store.linked(
        organizationId,
        "fake",
        "slack-followup"
      );
      expect(adopted).toMatchObject({ bound: false, connectionId });
      if (adopted === undefined) {
        return yield* Effect.dieMessage("Slack session was not adopted");
      }
      yield* threads.claim(AgentIdentityId.make(identity.body.id), {
        organizationId,
        conversationId,
        rootId: root.ts,
      });

      const followUp = (text: string) =>
        Effect.gen(function* () {
          const reply = yield* slack.reply({
            channel,
            user: memberId,
            threadTs: root.ts,
            text,
          });
          yield* receive(reply.envelope);
          return reply.envelope;
        });
      yield* followUp("Native reply with only an adopted session");

      const owned = yield* call(
        RUNS_PATH,
        json("POST", {
          connectionId,
          targetId: "demo",
          prompt: "Start the Avazal run",
          source: {
            _tag: "ChatThread",
            conversationId,
            threadRootId: root.ts,
            label: channel,
          },
          bound: true,
        })
      );
      expect(owned.status).toBe(201);
      const ownedId = owned.body.id as string;
      yield* Effect.promise(() =>
        db
          .update(agentRun)
          .set({ updatedAt: new Date(0) })
          .where(
            and(
              eq(agentRun.organizationId, organizationId),
              eq(agentRun.id, ownedId)
            )
          )
      );

      const text = "Native reply with both runs present";
      const envelope = yield* followUp(text);
      yield* receive(envelope);
      yield* followUp(text);

      const userTexts = (id: string) =>
        Effect.map(store.events(organizationId, id, 0), (events) =>
          events.flatMap(({ event }) =>
            event._tag === "UserMessage" ? [event.text] : []
          )
        );
      expect({
        adopted: yield* userTexts(adopted.id),
        owned: yield* userTexts(ownedId),
      }).toEqual({
        adopted: ["Check the readme"],
        owned: ["Start the Avazal run", text, text],
      });
    }).pipe(Effect.scoped)
  );
});
