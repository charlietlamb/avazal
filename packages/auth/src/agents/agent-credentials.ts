import { Database } from "@avazal/db/client";
import { agentRun } from "@avazal/db/schema";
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
import { isFinal, RunState } from "@avazal/schema/agents/runs/events";
import type { RunGrant } from "@avazal/schema/agents/runs/run-access";
import {
  type Agent,
  AgentId,
  type Member,
  type OrganizationId,
  UserId,
} from "@avazal/schema/principal";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { Auth } from "../auth";
import {
  type AgentKeyRow,
  decodeMetadata,
  deleteOwnedKey,
  deleteRunKeys,
  keysOwnedBy,
} from "./agent-key-rows";

const DAY_SECONDS = 86_400;

const StoredPermissions = Schema.parseJson(
  Schema.Record({ key: Schema.String, value: Schema.Array(Schema.String) })
);
const decodePermissions = Schema.decodeUnknownOption(StoredPermissions);
const decodeUserId = Schema.decodeUnknownOption(UserId);
const decodeAgentId = Schema.decodeUnknownOption(AgentId);
const decodeRunState = Schema.decodeUnknownOption(RunState);

export interface KeyOptions {
  readonly identityId?: string;
  readonly run?: RunGrant;
}

export interface VerifiedKey {
  readonly agent: Agent;
  readonly organizationId: OrganizationId;
  readonly userId: UserId;
}

export interface AgentCredentialsShape {
  readonly create: (
    member: Member,
    request: CreateAgentKey,
    options?: KeyOptions
  ) => Effect.Effect<CreatedAgentKey>;
  readonly list: (member: Member) => Effect.Effect<readonly AgentKey[]>;
  readonly revoke: (
    member: Member,
    keyId: AgentKeyId
  ) => Effect.Effect<boolean>;
  readonly revokeRun: (userId: UserId, runId: string) => Effect.Effect<void>;
  readonly verify: (
    secret: string
  ) => Effect.Effect<Option.Option<VerifiedKey>>;
}

export class AgentCredentials extends Context.Tag(
  "@avazal/auth/AgentCredentials"
)<AgentCredentials, AgentCredentialsShape>() {}

const belongsTo = (organizationId: OrganizationId, metadata: unknown) =>
  Option.exists(
    decodeMetadata(metadata),
    (found) => found.organizationId === organizationId
  );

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
        options?: KeyOptions
      ) {
        const created = yield* Effect.promise(() =>
          auth.api.createApiKey({
            body: {
              userId: member.userId,
              name: request.name,
              permissions: scopesToPermissions(request.scopes),
              metadata: {
                organizationId: member.organizationId,
                ...(options?.identityId === undefined
                  ? {}
                  : { identityId: options.identityId }),
                ...(options?.run === undefined ? {} : { run: options.run }),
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
      return rows.map(toAgentKey);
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

    const revokeRun = Effect.fn("AgentCredentials.revokeRun")(
      function* (userId: UserId, runId: string) {
        yield* Effect.promise(() => deleteRunKeys(db, userId, runId));
      },
      (effect, userId, runId) => Effect.annotateLogs(effect, { userId, runId })
    );

    const runEnded = (grant: RunGrant | undefined) =>
      grant === undefined
        ? Effect.succeed(false)
        : Effect.promise(() =>
            db
              .select({ state: agentRun.state })
              .from(agentRun)
              .where(eq(agentRun.id, grant.runId))
          ).pipe(
            Effect.map(([row]) =>
              Option.match(decodeRunState(row?.state), {
                onNone: () => true,
                onSome: isFinal,
              })
            )
          );

    const verify = Effect.fn("AgentCredentials.verify")(function* (
      secret: string
    ) {
      const result = yield* Effect.promise(() =>
        auth.api.verifyApiKey({ body: { key: secret } })
      );
      const key = result.valid ? result.key : null;
      if (key === null) {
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
        scopes.length === 0 ||
        (yield* runEnded(metadata.value.run))
      ) {
        return Option.none();
      }
      return Option.some<VerifiedKey>({
        userId: userId.value,
        organizationId: metadata.value.organizationId,
        agent: {
          agentId: agentId.value,
          credential: "api_key",
          name: key.name ?? "",
          scopes: scopes as Agent["scopes"],
          ...(metadata.value.identityId === undefined
            ? {}
            : { identityId: metadata.value.identityId }),
          ...(metadata.value.run === undefined
            ? {}
            : { run: metadata.value.run }),
        },
      });
    });

    return AgentCredentials.of({ create, list, revoke, revokeRun, verify });
  })
);
