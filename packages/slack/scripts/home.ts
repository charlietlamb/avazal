import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { HomeView } from "@avazal/schema/slack/views";
import { Config, Effect, Option, Schema } from "effect";
import { makeSlackSurfaces } from "../src/provider/writes/slack-surfaces";
import { AuthTest } from "../src/schemas/auth-test";
import { SlackWire } from "../src/transport/wire";
import { botCaller, SandboxWire } from "./sandbox";
import { assertSandboxTeam, SANDBOX_TEAM } from "./sandbox-team";

const FIXTURE = new URL("../fixtures/blocks/home.json", import.meta.url);
const SANDBOX_WORKSPACE = ChatWorkspaceId.make(`chws_${SANDBOX_TEAM}`);

const sandboxMember = Effect.gen(function* () {
  const token = yield* Config.redacted("SLACK_JIMBOB_TOKEN");
  const who = yield* (yield* SlackWire).call("auth.test", {}, AuthTest, {
    token,
    teamId: SANDBOX_TEAM,
  });
  yield* Effect.sync(() => assertSandboxTeam(who.team_id));
  return who.user_id;
});

const home = Effect.gen(function* () {
  const bot = yield* botCaller;
  const member = yield* Config.option(Config.string("SLACK_HOME_USER")).pipe(
    Effect.flatMap(
      Option.match({ onNone: () => sandboxMember, onSome: Effect.succeed })
    ),
    Effect.map(ExternalId.make)
  );
  const view = yield* Effect.promise(() => Bun.file(FIXTURE).text()).pipe(
    Effect.flatMap(Schema.decode(Schema.parseJson(HomeView)))
  );
  const surfaces = yield* makeSlackSurfaces(() =>
    Effect.succeed({
      grant: { providerAccountId: `${SANDBOX_TEAM}:${member}` },
      token: bot.token,
    })
  );
  yield* surfaces.publishHome(
    { workspaceId: SANDBOX_WORKSPACE, userExternalId: member },
    view
  );
  console.log(`views.publish ok: ${view.blocks.length} blocks to ${member}`);
});

await Effect.runPromise(home.pipe(Effect.provide(SandboxWire)));
