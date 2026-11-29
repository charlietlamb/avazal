import {
  AutumnConfig,
  autumnClient,
} from "@avazal/billing/services/autumn-config";
import { Database } from "@avazal/db/client";
import { member, organization, user } from "@avazal/db/schema";
import type { AccessRequest } from "@avazal/schema/access/requests";
import {
  type Entitlement,
  USAGE_FEATURES,
  type UsageFeature,
} from "@avazal/schema/billing";
import {
  HttpClient,
  HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import { and, asc, eq } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option, Schema } from "effect";
import {
  markApproved,
  type PendingRequest,
  pendingRequests,
  requestById,
  toAccessRequest,
} from "./access-request-rows";

export const ApprovalWorkspace = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  email: Schema.NullOr(Schema.String),
});
export type ApprovalWorkspace = typeof ApprovalWorkspace.Type;

class ApprovalsUnavailable extends Schema.TaggedError<ApprovalsUnavailable>()(
  "ApprovalsUnavailable",
  { reason: Schema.String }
) {}

class RequestNotFound extends Schema.TaggedError<RequestNotFound>()(
  "RequestNotFound",
  { id: Schema.String }
) {}

const AutumnCustomer = Schema.Struct({
  features: Schema.Record({ key: Schema.String, value: Schema.Unknown }),
});

const REQUEST_FEATURES: readonly Entitlement[] = ["assistant"];

const unavailable = (error: { readonly _tag: string }) =>
  new ApprovalsUnavailable({ reason: error._tag });

type Granted = readonly (Entitlement | UsageFeature)[];

interface ApprovedRequest {
  readonly granted: Granted;
  readonly request: AccessRequest;
}

export interface AccessApprovalsShape {
  readonly approve: (
    workspace: ApprovalWorkspace,
    features: readonly Entitlement[]
  ) => Effect.Effect<Granted, ApprovalsUnavailable>;
  readonly approveRequest: (
    id: string,
    features: readonly Entitlement[]
  ) => Effect.Effect<ApprovedRequest, ApprovalsUnavailable | RequestNotFound>;
  readonly find: (
    matches: readonly string[]
  ) => Effect.Effect<readonly ApprovalWorkspace[]>;
  readonly grantRequested: (
    organizationId: string
  ) => Effect.Effect<Granted, ApprovalsUnavailable>;
  readonly review: () => Effect.Effect<readonly PendingRequest[]>;
}

export class AccessApprovals extends Context.Tag(
  "@avazal/server/AccessApprovals"
)<AccessApprovals, AccessApprovalsShape>() {}

const matchesWorkspace =
  (matches: readonly string[]) => (workspace: ApprovalWorkspace) =>
    matches.length === 0 ||
    matches.some(
      (match) =>
        workspace.id === match ||
        workspace.email === match ||
        workspace.name.toLowerCase() === match.toLowerCase()
    );

export const AccessApprovalsLive = Layer.effect(
  AccessApprovals,
  Effect.gen(function* () {
    const db = yield* Database;
    const config = yield* AutumnConfig;
    const client = yield* HttpClient.HttpClient;
    const http = Option.map(config.secretKey, (secretKey) =>
      autumnClient(client, config.apiUrl, secretKey)
    );

    const find = Effect.fn("AccessApprovals.find")(function* (
      matches: readonly string[]
    ) {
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
      return workspaces.filter(matchesWorkspace(matches));
    });

    const approve = Effect.fn("AccessApprovals.approve")(
      function* (
        workspace: ApprovalWorkspace,
        features: readonly Entitlement[]
      ) {
        if (Option.isNone(http)) {
          return yield* new ApprovalsUnavailable({
            reason: "AUTUMN_SECRET_KEY is not set",
          });
        }
        const { execute } = http.value;
        const post = (path: string, body: unknown) =>
          HttpClientRequest.post(path).pipe(
            HttpClientRequest.bodyJson(body),
            Effect.flatMap(execute),
            Effect.scoped,
            Effect.mapError(unavailable)
          );
        const details = {
          name: workspace.name,
          email: workspace.email ?? undefined,
        };
        const customer = yield* post("/v1/customers", {
          id: workspace.id,
          ...details,
        }).pipe(
          Effect.zipRight(post(`/v1/customers/${workspace.id}`, details)),
          Effect.zipRight(post("/v1/customers", { id: workspace.id })),
          Effect.flatMap(HttpClientResponse.schemaBodyJson(AutumnCustomer)),
          Effect.scoped,
          Effect.mapError(unavailable)
        );
        const missing = <F extends string>(wanted: readonly F[]) =>
          wanted.filter((feature) => !(feature in customer.features));
        const usage = missing(USAGE_FEATURES);
        const entitlements = missing(features);
        yield* Effect.forEach(usage, (feature) =>
          post("/v1/balances/create", {
            customer_id: workspace.id,
            feature_id: feature,
            unlimited: true,
          })
        );
        yield* Effect.forEach(entitlements, (feature) =>
          post("/v1/balances/create", {
            customer_id: workspace.id,
            feature_id: feature,
          })
        );
        return [...usage, ...entitlements];
      },
      (effect, workspace) =>
        Effect.annotateLogs(effect, { organizationId: workspace.id })
    );

    const grant = (organizationId: string, features: readonly Entitlement[]) =>
      Effect.flatMap(find([organizationId]), ([workspace]) =>
        workspace === undefined
          ? Effect.succeed<Granted>([])
          : approve(workspace, [...REQUEST_FEATURES, ...features])
      );

    const grantRequested = Effect.fn("AccessApprovals.grantRequested")(
      (organizationId: string) => grant(organizationId, [])
    );

    const approveRequest = Effect.fn("AccessApprovals.approveRequest")(
      function* (id: string, features: readonly Entitlement[]) {
        const found = yield* Effect.promise(() => requestById(db, id));
        if (found === undefined) {
          return yield* new RequestNotFound({ id });
        }
        const granted =
          found.organizationId === null
            ? []
            : yield* grant(found.organizationId, features);
        const now = new Date(yield* Clock.currentTimeMillis);
        const approved = yield* Effect.promise(() => markApproved(db, id, now));
        if (approved === undefined) {
          return yield* new RequestNotFound({ id });
        }
        return { granted, request: yield* toAccessRequest(approved) };
      },
      (effect, id) => Effect.annotateLogs(effect, { accessRequestId: id })
    );

    const review = Effect.fn("AccessApprovals.review")(() =>
      Effect.promise(() => pendingRequests(db))
    );

    return AccessApprovals.of({
      approve,
      approveRequest,
      find,
      grantRequested,
      review,
    });
  })
);
