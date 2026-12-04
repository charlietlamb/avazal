import { AutumnConfigLive } from "@avazal/billing/services/autumn-config";
import { DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { Entitlement } from "@avazal/schema/billing";
import { FetchHttpClient } from "@effect/platform";
import { BunRuntime } from "@effect/platform-bun";
import { Console, Effect, Layer, Schema } from "effect";
import {
  AccessApprovals,
  AccessApprovalsLive,
} from "../src/billing/access-approvals";

const USAGE = [
  "usage: bun run billing:grant-access [workspace id, email or name ...] [--feature=gmail,calendar] [--apply]",
  "       bun run billing:grant-access --review",
  "       bun run billing:grant-access --approve <request id> [--feature=gmail,calendar]",
].join("\n");

const FEATURE_FLAG = "--feature=";
const APPROVE_FLAG = "--approve";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const approveAt = args.indexOf(APPROVE_FLAG);
const requestId = approveAt === -1 ? undefined : args[approveAt + 1];
const matches = args.filter(
  (arg, index) =>
    !arg.startsWith("--") && (approveAt === -1 || index !== approveAt + 1)
);
const entitlements = Schema.decodeUnknownSync(Schema.Array(Entitlement))(
  args
    .filter((arg) => arg.startsWith(FEATURE_FLAG))
    .flatMap((arg) => arg.slice(FEATURE_FLAG.length).split(","))
);

const grantedLine = (granted: readonly string[]) =>
  granted.length === 0 ? "already has access" : `granted ${granted.join(", ")}`;

const review = Effect.gen(function* () {
  const pending = yield* Effect.flatMap(AccessApprovals, (approvals) =>
    approvals.review()
  );
  yield* Console.log(`${pending.length} pending access requests`);
  yield* Effect.forEach(pending, (request) =>
    Console.log(
      [
        `  ${request.id}  ${request.email}`,
        request.organizationId ?? "no workspace",
        request.referrerEmail ? `via ${request.referrerEmail}` : "no referral",
        request.sourceObjectId ? `from ${request.sourceObjectId}` : "",
      ]
        .filter((part) => part !== "")
        .join("  ")
    )
  );
});

const approveRequest = (id: string) =>
  Effect.flatMap(AccessApprovals, (approvals) =>
    approvals.approveRequest(id, entitlements)
  ).pipe(
    Effect.flatMap(({ granted, request }) =>
      Console.log(
        `Approved ${request.email} (${request.id}): ${grantedLine(granted)}`
      )
    )
  );

const grantWorkspaces = Effect.gen(function* () {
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
                  Console.log(`    ${grantedLine(granted)}`)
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

const program = Effect.suspend(() => {
  if (args.includes("--help") || (approveAt !== -1 && !requestId)) {
    return Console.log(USAGE);
  }
  if (requestId) {
    return approveRequest(requestId);
  }
  return args.includes("--review") ? review : grantWorkspaces;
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
