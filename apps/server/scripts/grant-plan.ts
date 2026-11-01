import { AutumnConfig, AutumnConfigLive } from "@avazal/billing/autumn-config";
import { Database, DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { member, organization, user } from "@avazal/db/schema";
import {
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
} from "@effect/platform";
import { BunRuntime } from "@effect/platform-bun";
import { and, asc, eq } from "drizzle-orm";
import { Console, Effect, Layer, Option, Redacted } from "effect";

const USAGE = "usage: bun run billing:grant-plan <plan-id> [--apply]";

const [planId, flag] = process.argv.slice(2);

const program = Effect.gen(function* () {
  if (!planId || planId.startsWith("--")) {
    return yield* Console.error(USAGE);
  }
  const apply = flag === "--apply";
  const config = yield* AutumnConfig;
  if (Option.isNone(config.secretKey)) {
    return yield* Console.error("AUTUMN_SECRET_KEY is not set");
  }
  const secretKey = config.secretKey.value;
  const http = (yield* HttpClient.HttpClient).pipe(
    HttpClient.mapRequest((request) =>
      request.pipe(
        HttpClientRequest.prependUrl(config.apiUrl),
        HttpClientRequest.bearerToken(Redacted.value(secretKey))
      )
    ),
    HttpClient.filterStatusOk
  );
  const post = (path: string, body: unknown) =>
    HttpClientRequest.post(path).pipe(
      HttpClientRequest.bodyJson(body),
      Effect.flatMap(http.execute),
      Effect.scoped
    );

  const db = yield* Database;
  const workspaces = yield* Effect.promise(() =>
    db
      .selectDistinctOn([organization.id], {
        id: organization.id,
        name: organization.name,
        email: user.email,
      })
      .from(organization)
      .leftJoin(
        member,
        and(
          eq(member.organizationId, organization.id),
          eq(member.role, "owner")
        )
      )
      .leftJoin(user, eq(user.id, member.userId))
      .orderBy(organization.id, asc(member.createdAt))
  );
  yield* Console.log(
    `${apply ? "Granting" : "Would grant"} ${planId} to ${workspaces.length} workspaces`
  );
  for (const workspace of workspaces) {
    const details = {
      name: workspace.name,
      email: workspace.email ?? undefined,
    };
    yield* Console.log(
      `  ${workspace.name} <${workspace.email ?? "no owner"}> (${workspace.id})`
    );
    if (apply) {
      yield* post("/v1/customers", { id: workspace.id, ...details });
      yield* post(`/v1/customers/${workspace.id}`, details);
      yield* post("/v1/attach", {
        customer_id: workspace.id,
        product_id: planId,
      }).pipe(
        Effect.catchAll((error) =>
          Console.error(`    plan not attached: ${String(error)}`)
        )
      );
    }
  }
  if (!apply) {
    yield* Console.log("Dry run. Pass --apply to grant.");
  }
});

program.pipe(
  Effect.provide(
    Layer.mergeAll(
      AutumnConfigLive,
      FetchHttpClient.layer,
      DatabaseLive.pipe(Layer.provide(DatabaseConfigLive))
    )
  ),
  BunRuntime.runMain
);
