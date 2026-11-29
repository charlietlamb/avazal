import { AutumnConfigLive } from "@avazal/billing/services/autumn-config";
import { DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { Entitlement } from "@avazal/schema/billing";
import { FetchHttpClient } from "@effect/platform";
import { BunRuntime } from "@effect/platform-bun";
import { Console, Effect, Layer, Schema } from "effect";
import {
  AccessApprovals,
  AccessApprovalsLive,
} from "../src/billing/access-approvals";

const USAGE =
  "usage: bun run billing:grant-access [workspace id, email or name ...] [--feature=gmail,calendar] [--apply]";

const FEATURE_FLAG = "--feature=";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const matches = args.filter((arg) => !arg.startsWith("--"));
const entitlements = Schema.decodeUnknownSync(Schema.Array(Entitlement))(
  args
    .filter((arg) => arg.startsWith(FEATURE_FLAG))
    .flatMap((arg) => arg.slice(FEATURE_FLAG.length).split(","))
);

const program = Effect.gen(function* () {
  if (args.includes("--help")) {
    return yield* Console.log(USAGE);
  }
  const approvals = yield* AccessApprovals;
  const workspaces = yield* approvals.find(matches);
  yield* Console.log(
    `${apply ? "Granting" : "Would grant"} access to ${workspaces.length} workspaces`
  );
  yield* Effect.forEach(workspaces, (workspace) =>
    Console.log(
      `  ${workspace.name} <${workspace.email ?? "no owner"}> (${workspace.id})`
    ).pipe(
      Effect.zipRight(
        apply
          ? approvals
              .approve(workspace, entitlements)
              .pipe(
                Effect.flatMap((granted) =>
                  Console.log(
                    granted.length === 0
                      ? "    already has access"
                      : `    granted ${granted.join(", ")}`
                  )
                )
              )
          : Effect.void
      )
    )
  );
  if (!apply) {
    yield* Console.log("Dry run. Pass --apply to grant.");
  }
});

program.pipe(
  Effect.provide(
    AccessApprovalsLive.pipe(
      Layer.provide(
        Layer.mergeAll(
          AutumnConfigLive,
          FetchHttpClient.layer,
          DatabaseLive.pipe(Layer.provide(DatabaseConfigLive))
        )
      )
    )
  ),
  BunRuntime.runMain
);
