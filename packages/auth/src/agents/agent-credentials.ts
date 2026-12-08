import { Database } from "@avazal/db/client";
import type {
  AgentKey,
  AgentKeyId,
  CreateAgentKey,
  CreatedAgentKey,
} from "@avazal/schema/agents/agent-keys";
import {
  scopesFromPermissions,
  scopesToPermissions,
} from "@avazal/schema/agents/agent-scopes";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { RateLimited } from "@avazal/schema/errors";
import {
  type Agent,
  AgentId,
  type Member,
  type OrganizationId,
  UserId,
} from "@avazal/schema/principal";
import { Context, Duration, Effect, Layer, Option, Schema } from "effect";
import { Auth } from "../auth";
import { DAY_SECONDS } from "./agent-key-options";
import {
  type AgentKeyRow,
  decodeMetadata,
  deleteOwnedKey,
  keysOwnedBy,
} from "./agent-key-rows";

const StoredPermissions = Schema.parseJson(
  Schema.Record({ key: Schema.String, value: Schema.Array(Schema.String) })
);
const decodePermissions = Schema.decodeUnknownOption(StoredPermissions);
const decodeUserId = Schema.decodeUnknownOption(UserId);
const decodeAgentId = Schema.decodeUnknownOption(AgentId);

const decodeThrottle = Schema.decodeUnknownOption(
  Schema.Struct({
    code: Schema.Literal("RATE_LIMITED"),
    details: Schema.Struct({
      tryAgainIn: Schema.NonNegative.pipe(Schema.finite()),
    }),
  })
);

export interface VerifiedKey {
  readonly agent: Agent;
  readonly organizationId: OrganizationId;
  readonly purpose?: "approval";
  readonly runId: Option.Option<AgentRunId>;
  readonly userId: UserId;
}

type KeyBinding =
  | {
      readonly identityId?: string;
      readonly runId?: AgentRunId;
      readonly purpose?: never;
    }
  | {
      readonly purpose: "approval";
      readonly runId: AgentRunId;
      readonly identityId?: never;
    };

export interface AgentCredentialsShape {
  readonly create: (
    member: Member,
    request: CreateAgentKey,
    binding?: KeyBinding
  ) => Effect.Effect<CreatedAgentKey>;
  readonly list: (member: Member) => Effect.Effect<readonly AgentKey[]>;
  readonly revoke: (
    member: Member,
    keyId: AgentKeyId
  ) => Effect.Effect<boolean>;
  readonly verify: (
    secret: string
  ) => Effect.Effect<Option.Option<VerifiedKey>, RateLimited>;
}

export class AgentCredentials extends Context.Tag(
  "@avazal/auth/AgentCredentials"
)<AgentCredentials, AgentCredentialsShape>() {}

const belongsTo = (organizationId: OrganizationId, metadata: unknown) =>
  Option.exists(
    decodeMetadata(metadata),
    (found) => found.organizationId === organizationId
  );

const isRunKey = (metadata: unknown) =>
  Option.exists(decodeMetadata(metadata), (found) => found.runId !== undefined);

const toAgentKey = (row: AgentKeyRow): AgentKey => ({
  id: row.id as AgentKeyId,
  name: row.name ?? "",
  start: row.start,
  scopes: scopesFromPermissions(
    Option.getOrUndefined(decodePermissions(row.permissions))
  ) as AgentKey["scopes"],
  identityId: Option.getOrNull(
    Option.flatMapNullable(
      decodeMetadata(row.metadata),
      (found) => found.identityId
    )
  ),
  createdAt: row.createdAt ?? new Date(0),
  expiresAt: row.expiresAt,
  lastUsedAt: row.lastRequest,
});

export const AgentCredentialsLive = Layer.effect(
  AgentCredentials,
  Effect.gen(function* () {
    const auth = yield* Auth;
    const db = yield* Database;

    const ownedKeys = (member: Member) =>
      Effect.promise(() => keysOwnedBy(db, member.userId)).pipe(
        Effect.map((rows) =>
          rows.filter((row) => belongsTo(member.organizationId, row.metadata))
        )
      );

    const create = Effect.fn("AgentCredentials.create")(
      function* (
        member: Member,
        request: CreateAgentKey,
        binding?: KeyBinding
      ) {
        const created = yield* Effect.promise(() =>
          auth.api.createApiKey({
            body: {
              userId: member.userId,
              name: request.name,
              permissions: scopesToPermissions(request.scopes),
              metadata: {
                ...(binding?.purpose === "approval"
                  ? {
                      approvalOrganizationId: member.organizationId,
                      purpose: binding.purpose,
                    }
                  : { organizationId: member.organizationId }),
                ...(binding?.identityId === undefined
                  ? {}
                  : { identityId: binding.identityId }),
                ...(binding?.runId === undefined
                  ? {}
                  : { runId: binding.runId }),
                ...(request.endsWithSession === true &&
                member.sessionId !== undefined
                  ? { sessionId: member.sessionId }
                  : {}),
              },
              ...(request.expiresInDays === undefined
                ? {}
                : { expiresIn: request.expiresInDays * DAY_SECONDS }),
            },
          })
        );
        const rows = yield* ownedKeys(member);
        const row = rows.find((found) => found.id === created.id);
        if (row === undefined) {
          return yield* Effect.dieMessage("Created API key was not stored");
        }
        return { key: toAgentKey(row), secret: created.key };
      },
      (effect, member) =>
        Effect.annotateLogs(effect, {
          userId: member.userId,
          organizationId: member.organizationId,
        })
    );

    const list = Effect.fn("AgentCredentials.list")(function* (member: Member) {
      const rows = yield* ownedKeys(member);
      return rows.filter((row) => !isRunKey(row.metadata)).map(toAgentKey);
    });

    const revoke = Effect.fn("AgentCredentials.revoke")(
      function* (member: Member, keyId: AgentKeyId) {
        const owned = yield* ownedKeys(member);
        if (!owned.some((row) => row.id === keyId)) {
          return false;
        }
        const deleted = yield* Effect.promise(() =>
          deleteOwnedKey(db, member.userId, keyId)
        );
        return deleted !== undefined;
      },
      (effect, _member, keyId) => Effect.annotateLogs(effect, { keyId })
    );

    const verify = Effect.fn("AgentCredentials.verify")(function* (
      secret: string
    ) {
      const result = yield* Effect.promise(() =>
        auth.api.verifyApiKey({ body: { key: secret } })
      );
      const key = result.valid ? result.key : null;
      if (key === null) {
        const throttle = decodeThrottle(result.error);
        if (Option.isSome(throttle)) {
          const delay = Duration.millis(throttle.value.details.tryAgainIn);
          return yield* new RateLimited({
            message: "This API key is making too many requests.",
            retryAfterSeconds: Math.max(
              1,
              Math.ceil(Duration.toSeconds(delay))
            ),
          });
        }
        return Option.none();
      }
      const userId = decodeUserId(key.referenceId);
      const agentId = decodeAgentId(key.id);
      const metadata = decodeMetadata(key.metadata);
      const scopes = scopesFromPermissions(key.permissions);
      if (
        Option.isNone(userId) ||
        Option.isNone(agentId) ||
        Option.isNone(metadata) ||
        scopes.length === 0
      ) {
        return Option.none();
      }
      return Option.some<VerifiedKey>({
        userId: userId.value,
        organizationId: metadata.value.organizationId,
        runId: Option.fromNullable(metadata.value.runId),
        ...(metadata.value.purpose === undefined
          ? {}
          : { purpose: metadata.value.purpose }),
        agent: {
          agentId: agentId.value,
          credential: "api_key",
          name: key.name ?? "",
          scopes: scopes as Agent["scopes"],
          ...(metadata.value.identityId === undefined
            ? {}
            : { identityId: metadata.value.identityId }),
        },
      });
    });

    return AgentCredentials.of({ create, list, revoke, verify });
  })
);
