import { Connections } from "@avazal/agents/repositories/connections";
import { RunControl } from "@avazal/agents/services/run-control";
import { Database } from "@avazal/db/client";
import type { DemoEventOf } from "@avazal/schema/dev/demo";
import { Effect } from "effect";
import { DemoUnavailable } from "./demo-errors";
import { demoMailbox, memberOf } from "./demo-owner";

const SCRIPTED_HARNESS = "fake";

export const makeDemoAgents = Effect.gen(function* () {
  const db = yield* Database;
  const connections = yield* Connections;
  const runs = yield* RunControl;

  const start = ({ title, prompt }: DemoEventOf<"AgentRun">) =>
    Effect.gen(function* () {
      const member = yield* Effect.flatMap(demoMailbox, memberOf);
      const scripted = (yield* connections.list(member)).find(
        (credential) => credential.harness === SCRIPTED_HARNESS
      );
      if (scripted === undefined) {
        return yield* new DemoUnavailable({
          reason: "The scripted agent key is missing. Reset the demo.",
        });
      }
      yield* runs.start(member, {
        connectionId: scripted.id,
        targetId: scripted.targets[0]?.id ?? null,
        title,
        prompt,
        source: { _tag: "Direct" },
        bound: false,
      });
    }).pipe(
      Effect.provideService(Database, db),
      Effect.catchTags({
        ConnectionNotFound: ({ message }) =>
          new DemoUnavailable({ reason: message }),
        AgentRejected: ({ message }) =>
          new DemoUnavailable({ reason: message }),
      }),
      Effect.withSpan("DemoAgents.start")
    );

  return { start };
});
