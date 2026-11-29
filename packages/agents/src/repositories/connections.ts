import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { agentConnection } from "@avazal/db/schema";
import type { ConnectionAccessKind } from "@avazal/schema/agents/connections/access";
import type {
  ConnectInput,
  Connection,
  ConnectionStatus,
} from "@avazal/schema/agents/connections/connection";
import { harnessOfKey } from "@avazal/schema/agents/connections/providers";
import type { Secret } from "@avazal/schema/agents/connections/secret";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import {
  type AgentRejected,
  ConnectionNotFound,
  KeyNotRecognised,
} from "@avazal/schema/agents/runs/errors";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { KEY_AGENT_NAMES } from "@avazal/schema/agents/runs/routes";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import { HttpClient } from "@effect/platform";
import { and, asc, eq, getTableColumns, or, type SQL, sql } from "drizzle-orm";
import {
  Array as Arr,
  Clock,
  Context,
  Effect,
  Layer,
  Match,
  type Option,
  Redacted,
} from "effect";
import { clientOf } from "../harness/client-of";
import type { HarnessClient } from "../harness/harness";
import { rejected } from "../harness/harness-error";
import { RepoAccess, usesRepos } from "../ports/repo-access";
import { Harnesses } from "../services/harnesses";
import { keyHint, viewOf } from "./connection-rows";
import { SealedConnections } from "./sealed-rows";

export interface Resolved {
  readonly client: HarnessClient;
  readonly connection: Connection;
}

export interface Holder {
  readonly organizationId: string;
  readonly userId: string;
}

export interface ConnectionsShape {
  readonly connect: (
    member: Member,
    input: ConnectInput
  ) => Effect.Effect<Connection, KeyNotRecognised | AgentRejected>;
  readonly list: (member: Member) => Effect.Effect<readonly Connection[]>;
  readonly mark: (id: string, status: ConnectionStatus) => Effect.Effect<void>;
  readonly open: (
    organizationId: string,
    id: string
  ) => Effect.Effect<Option.Option<Resolved>>;
  readonly openAll: (
    holder: Holder,
    harness: HarnessId
  ) => Effect.Effect<readonly Resolved[]>;
  readonly remove: (
    member: Member,
    id: AgentConnectionId
  ) => Effect.Effect<void, ConnectionNotFound>;
  readonly resolve: (
    holder: Holder,
    id: AgentConnectionId
  ) => Effect.Effect<Resolved, ConnectionNotFound>;
}

export class Connections extends Context.Tag("@avazal/agents/Connections")<
  Connections,
  ConnectionsShape
>() {}

const notFound = () =>
  new ConnectionNotFound({
    message: "No agent connection with that id is yours.",
  });

const { secret: _secret, ...listed } = getTableColumns(agentConnection);

const MAX_OPEN = 20;

interface Routed {
  readonly harness: HarnessId;
  readonly hint: string;
  readonly secret: Secret;
  readonly shared: boolean;
}

const ACCESS_OF_SECRET = {
  Key: "key",
  OAuth: "oauth",
  Routine: "routine",
} as const satisfies Record<Secret["_tag"], ConnectionAccessKind>;

const inputRoute = (input: ConnectInput) =>
  Match.valueTags(input, {
    PasteKey: ({ key, shared }) =>
      Effect.map(
        Effect.orElseFail(
          harnessOfKey(key),
          () =>
            new KeyNotRecognised({
              message: `That key is not a ${KEY_AGENT_NAMES} key. Check you copied the whole key.`,
            })
        ),
        (harness): Routed => ({
          harness,
          hint: keyHint(key),
          secret: { _tag: "Key", key: Redacted.make(key) },
          shared,
        })
      ),
    PasteRoutine: ({ fireUrl, token }) =>
      Effect.succeed<Routed>({
        harness: "claude",
        hint: "",
        secret: { _tag: "Routine", fireUrl, token },
        shared: false,
      }),
  });

const visibleTo = (holder: Holder) =>
  and(
    eq(agentConnection.organizationId, holder.organizationId),
    or(
      eq(agentConnection.ownerUserId, holder.userId),
      eq(agentConnection.shared, true)
    )
  );

export const ConnectionsLive = Layer.effect(
  Connections,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const harnesses = yield* Harnesses;
    const repos = yield* RepoAccess;
    const http = yield* HttpClient.HttpClient;
    const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

    const select = (where: SQL | undefined) =>
      Effect.promise(() =>
        db
          .select(listed)
          .from(agentConnection)
          .where(where)
          .orderBy(asc(agentConnection.createdAt))
      );

    const clientFor = (harness: HarnessId, secret: Secret) =>
      harnesses.get(harness).pipe(
        Effect.orDieWith(() => new Error(`harness ${harness} is off`)),
        Effect.flatMap((found) => clientOf(found, secret)),
        Effect.provideService(HttpClient.HttpClient, http)
      );

    const openRows = (
      organizationId: string,
      where: SQL | undefined,
      limit: number,
      first: readonly SQL[] = []
    ) =>
      Effect.promise(() =>
        db
          .select()
          .from(agentConnection)
          .where(and(eq(agentConnection.organizationId, organizationId), where))
          .orderBy(...first, asc(agentConnection.createdAt))
          .limit(limit)
      ).pipe(
        Effect.flatMap((rows) => sealed.open(SealedConnections, rows)),
        Effect.flatMap((rows) =>
          Effect.forEach(rows, (row) => {
            const connection = viewOf(row, row.ownerUserId);
            return Effect.map(
              clientFor(connection.harness, row.secret),
              (client): Resolved => ({ connection, client })
            );
          })
        )
      );

    const openRow = (organizationId: string, where: SQL | undefined) =>
      Effect.map(openRows(organizationId, where, 1), Arr.head);

    const insert = Effect.fn("Connections.insert")(function* (
      member: Member,
      { harness, secret, hint, shared }: Routed
    ) {
      const client = yield* clientFor(harness, secret);
      const probe = yield* Effect.mapError(client.probe, rejected);
      const targets = usesRepos(harnesses.get(harness))
        ? yield* repos.targets(member.organizationId)
        : probe.targets;
      const id = yield* makeBrandedId(AgentConnectionId, "acred");
      const at = yield* now;
      const row = {
        id,
        organizationId: member.organizationId,
        ownerUserId: member.userId,
        provider: HARNESS_INFO[harness].provider,
        accessKind: ACCESS_OF_SECRET[secret._tag],
        label: HARNESS_INFO[harness].name,
        principal: probe.principal,
        hint,
        shared,
        status: "ok",
        targets,
        createdAt: at,
        updatedAt: at,
      };
      const [sealedRow] = yield* sealed.seal(SealedConnections, [
        { ...row, secret },
      ]);
      if (sealedRow === undefined) {
        return yield* Effect.die(new Error("sealing returned no row"));
      }
      yield* Effect.promise(() => db.insert(agentConnection).values(sealedRow));
      return viewOf(row, member.userId);
    });

    return Connections.of({
      list: (member) =>
        select(visibleTo(member)).pipe(
          Effect.map(Arr.map((row) => viewOf(row, member.userId))),
          Effect.withSpan("Connections.list")
        ),
      connect: (member, input) =>
        Effect.flatMap(inputRoute(input), (routed) => insert(member, routed)),
      remove: (member, id) =>
        Effect.promise(() =>
          db
            .delete(agentConnection)
            .where(
              and(
                eq(agentConnection.organizationId, member.organizationId),
                eq(agentConnection.ownerUserId, member.userId),
                eq(agentConnection.id, id)
              )
            )
            .returning({ id: agentConnection.id })
        ).pipe(
          Effect.filterOrFail(Arr.isNonEmptyReadonlyArray, notFound),
          Effect.asVoid,
          Effect.withSpan("Connections.remove")
        ),
      resolve: (holder, id) =>
        openRow(
          holder.organizationId,
          and(eq(agentConnection.id, id), visibleTo(holder))
        ).pipe(
          Effect.flatten,
          Effect.orElseFail(notFound),
          Effect.annotateLogs({ connectionId: id }),
          Effect.withSpan("Connections.resolve")
        ),
      openAll: (holder, harness) =>
        openRows(
          holder.organizationId,
          and(
            visibleTo(holder),
            eq(agentConnection.provider, HARNESS_INFO[harness].provider),
            eq(agentConnection.status, "ok")
          ),
          MAX_OPEN,
          [sql`${agentConnection.ownerUserId} = ${holder.userId} desc`]
        ).pipe(Effect.withSpan("Connections.openAll")),
      open: (organizationId, id) =>
        openRow(organizationId, eq(agentConnection.id, id)).pipe(
          Effect.withSpan("Connections.open")
        ),
      mark: (id, status) =>
        Effect.flatMap(now, (at) =>
          Effect.promise(() =>
            db
              .update(agentConnection)
              .set({ status, updatedAt: at })
              .where(eq(agentConnection.id, id))
          )
        ).pipe(Effect.asVoid, Effect.withSpan("Connections.mark")),
    });
  })
);
