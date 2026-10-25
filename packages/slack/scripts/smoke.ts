import { ExternalId } from "@avazal/schema/chat-ids";
import { Effect } from "effect";
import { historyChanges } from "../src/mapping/from-history";
import {
  AuthTest,
  ConversationsList,
  MessagePage,
} from "../src/schemas/responses";
import { SlackWire } from "../src/wire";
import {
  botCaller,
  SANDBOX_CHANNELS,
  SANDBOX_TEAM,
  SandboxWire,
} from "./sandbox";

const smoke = Effect.gen(function* () {
  const wire = yield* SlackWire;
  const caller = yield* botCaller;
  const who = yield* wire.call("auth.test", {}, AuthTest, caller);
  if (who.team_id !== SANDBOX_TEAM) {
    return yield* Effect.die(`refusing to run against team ${who.team_id}`);
  }
  const listed = yield* wire.call(
    "conversations.list",
    { types: "public_channel", limit: 100 },
    ConversationsList,
    caller
  );
  console.log(`auth.test ok: team ${who.team_id}`);
  console.log(`conversations.list ok: ${listed.channels.length} channels`);
  for (const channel of SANDBOX_CHANNELS) {
    const page = yield* wire.call(
      "conversations.history",
      { channel, limit: 15 },
      MessagePage,
      caller
    );
    const changes = historyChanges(ExternalId.make(channel), page.messages);
    const upserts = changes.filter(
      (change) => change._tag === "MessageUpserted"
    );
    console.log(
      `conversations.history ${channel} ok: ${page.messages.length} messages, ${upserts.length} mapped`
    );
  }
});

await Effect.runPromise(smoke.pipe(Effect.provide(SandboxWire)));
