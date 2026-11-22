import {
  AutumnConfig,
  AutumnConfigLive,
} from "@avazal/billing/services/autumn-config";
import { Database, DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { member, organization, user } from "@avazal/db/schema";
import { Entitlement, USAGE_FEATURES } from "@avazal/schema/billing";
import {
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import { BunRuntime } from "@effect/platform-bun";
import { and, asc, eq } from "drizzle-orm";
import { Console, Effect, Layer, Option, Redacted, Schema } from "effect";

const USAGE =
  "usage: bun run billing:grant-access [workspace id, email or name ...] [--feature=gmail,calendar] [--apply]";

const FEATURE_FLAG = "--feature=";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const matches = args.filter((arg) => !arg.startsWith("--"));
const decodeEntitlements = Schema.decodeUnknownSync(Schema.Array(Entitlement));
const entitlements = decodeEntitlements(
  args
    .filter((arg) => arg.startsWith(FEATURE_FLAG))
    .flatMap((arg) => arg.slice(FEATURE_FLAG.length).split(","))
);

const AutumnCustomer = Schema.Struct({
  features: Schema.Record({ key: Schema.String, value: Schema.Unknown }),
});

interface Workspace {
  readonly email: string | null;
  readonly id: string;
  readonly name: string;
}

const isMatch = (workspace: Workspace) =>
  matches.length === 0 ||
  matches.some(
    (match) =>
      workspace.id === match ||
      workspace.email === match ||
      workspace.name.toLowerCase() === match.toLowerCase()
  );

const program = Effect.gen(function* () {
  if (args.includes("--help")) {
    return yield* Console.log(USAGE);
  }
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
  const upsertCustomer = (workspace: Workspace) => {
    const details = {
      name: workspace.name,
      email: workspace.email ?? undefined,
    };
    return post("/v1/customers", { id: workspace.id, ...details }).pipe(
      Effect.zipRight(post(`/v1/customers/${workspace.id}`, details)),
      Effect.zipRight(post("/v1/customers", { id: workspace.id })),
      Effect.flatMap(HttpClientResponse.schemaBodyJson(AutumnCustomer)),
      Effect.scoped
    );
  };

  const db = yield* Database;
  const workspaces = (yield* Effect.promise(() =>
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
  )).filter(isMatch);

  yield* Console.log(
    `${apply ? "Granting" : "Would grant"} access to ${workspaces.length} workspaces`
  );
  for (const workspace of workspaces) {
    yield* Console.log(
      `  ${workspace.name} <${workspace.email ?? "no owner"}> (${workspace.id})`
    );
    if (apply) {
      const customer = yield* upsertCustomer(workspace);
      const missing = USAGE_FEATURES.filter(
        (feature) => !(feature in customer.features)
      );
      for (const feature of missing) {
        yield* post("/v1/balances/create", {
          customer_id: workspace.id,
          feature_id: feature,
          unlimited: true,
        });
      }
      const missingFeatures = entitlements.filter(
        (feature) => !(feature in customer.features)
      );
      for (const feature of missingFeatures) {
        yield* post("/v1/balances/create", {
          customer_id: workspace.id,
          feature_id: feature,
        });
      }
      const granted = [...missing, ...missingFeatures];
      yield* Console.log(
        granted.length === 0
          ? "    already has access"
          : `    granted ${granted.join(", ")}`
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
