import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { advisoryXactLock } from "@avazal/db/advisory-lock";
import { Database } from "@avazal/db/client";
import { linearConnection } from "@avazal/db/schema";
import { isUniqueViolation } from "@avazal/db-client/unique-violation";
import type { LinearWorkspace } from "@avazal/schema/linear/linear";
import { eq } from "drizzle-orm";
import {
  Array as Arr,
  Clock,
  Context,
  Effect,
  Either,
  Layer,
  Option,
  Redacted,
  Runtime,
} from "effect";
import {
  LinearAlreadyConnected,
  type LinearError,
  LinearUnavailable,
} from "../linear-errors";
import { LinearProvider, type LinearTokens } from "../linear-provider";
import { SealedLinearConnections } from "./sealed-rows";

const REFRESH_EARLY_MS = 5 * 60 * 1000;

export interface LinearAccess {
  readonly token: Redacted.Redacted<string>;
  readonly workspace: LinearWorkspace;
}

interface LinearConnectInput {
  readonly code: string;
  readonly organizationId: string;
  readonly redirectUri: string;
  readonly userId: string;
}

export interface LinearConnectionsShape {
  readonly access: (
    organizationId: string
  ) => Effect.Effect<Option.Option<LinearAccess>, LinearUnavailable>;
  readonly connect: (
    input: LinearConnectInput
  ) => Effect.Effect<LinearWorkspace, LinearError | LinearAlreadyConnected>;
  readonly disconnect: (organizationId: string) => Effect.Effect<void>;
  readonly forget: (linearOrganizationId: string) => Effect.Effect<void>;
  readonly organizationsOf: (
    linearOrganizationId: string
  ) => Effect.Effect<readonly string[]>;
  readonly workspace: (
    organizationId: string
  ) => Effect.Effect<Option.Option<LinearWorkspace>>;
}

export class LinearConnections extends Context.Tag(
  "@avazal/linear/LinearConnections"
)<LinearConnections, LinearConnectionsShape>() {}

type Row = typeof linearConnection.$inferSelect;

const workspaceOf = (row: Row): LinearWorkspace => ({
  id: row.linearOrganizationId,
  name: row.name,
  urlKey: row.urlKey,
});

const ofOrganization = (organizationId: string) =>
  eq(linearConnection.organizationId, organizationId);

export const LinearConnectionsLive = Layer.effect(
  LinearConnections,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const provider = yield* LinearProvider;
    const run = Runtime.runPromise(yield* Effect.runtime<never>());

    const rowOf = (exec: Pick<typeof db, "select">, organizationId: string) =>
      Effect.promise(() =>
        exec
          .select()
          .from(linearConnection)
          .where(ofOrganization(organizationId))
      ).pipe(Effect.map(Arr.head));

    const fresh = (row: Row) =>
      Effect.map(
        Clock.currentTimeMillis,
        (now) => row.expiresAt.getTime() - now > REFRESH_EARLY_MS
      );

    const tokensOf = (row: Row) =>
      sealed
        .open(SealedLinearConnections, [row])
        .pipe(Effect.flatMap(Arr.head), Effect.orDie);

    const accessOf = (row: Row) =>
      Effect.map(
        tokensOf(row),
        ({ accessToken }): LinearAccess => ({
          token: Redacted.make(accessToken),
          workspace: workspaceOf(row),
        })
      );

    const sealTokens = (organizationId: string, tokens: LinearTokens) =>
      sealed
        .seal(SealedLinearConnections, [
          {
            organizationId,
            accessToken: Redacted.value(tokens.accessToken),
            refreshToken: Redacted.value(tokens.refreshToken),
          },
        ])
        .pipe(
          Effect.flatMap(Arr.head),
          Effect.orDie,
          Effect.map((cells) => ({ ...cells, expiresAt: tokens.expiresAt }))
        );

    type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

    const renew = (tx: Transaction, organizationId: string) =>
      Effect.gen(function* () {
        const found = yield* rowOf(tx, organizationId);
        if (Option.isNone(found) || (yield* fresh(found.value))) {
          return yield* Effect.transposeMapOption(found, accessOf);
        }
        const row = found.value;
        const { refreshToken } = yield* tokensOf(row);
        const refreshed = yield* Effect.either(
          provider.refresh(Redacted.make(refreshToken))
        );
        if (Either.isLeft(refreshed)) {
          if (refreshed.left._tag === "LinearUnavailable") {
            return yield* refreshed.left;
          }
          yield* Effect.promise(() =>
            tx.delete(linearConnection).where(ofOrganization(organizationId))
          );
          yield* Effect.logWarning("Linear refused the refresh token");
          return Option.none<LinearAccess>();
        }
        const cells = yield* sealTokens(organizationId, refreshed.right);
        yield* Effect.promise(() =>
          tx
            .update(linearConnection)
            .set(cells)
            .where(ofOrganization(organizationId))
        );
        return Option.some<LinearAccess>({
          token: refreshed.right.accessToken,
          workspace: workspaceOf(row),
        });
      });

    const renewed = (organizationId: string) =>
      Effect.tryPromise({
        try: () =>
          db.transaction(async (tx) => {
            await advisoryXactLock(
              tx,
              `linear-connection:${organizationId}`,
              "hashtextextended"
            );
            return run(renew(tx, organizationId));
          }),
        catch: () => new LinearUnavailable({ reason: "refresh failed" }),
      });

    const save = (values: typeof linearConnection.$inferInsert) =>
      Effect.tryPromise({
        try: () =>
          db.insert(linearConnection).values(values).onConflictDoUpdate({
            target: linearConnection.organizationId,
            set: values,
          }),
        catch: (error) => error,
      }).pipe(
        Effect.catchAll((error) =>
          isUniqueViolation(error)
            ? Effect.fail(new LinearAlreadyConnected())
            : Effect.die(error)
        )
      );

    return LinearConnections.of({
      workspace: (organizationId) =>
        rowOf(db, organizationId).pipe(
          Effect.map(Option.map(workspaceOf)),
          Effect.withSpan("LinearConnections.workspace")
        ),
      access: (organizationId) =>
        rowOf(db, organizationId).pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.succeedNone,
              onSome: (row) =>
                Effect.flatMap(fresh(row), (isFresh) =>
                  isFresh
                    ? Effect.asSome(accessOf(row))
                    : renewed(organizationId)
                ),
            })
          ),
          Effect.withSpan("LinearConnections.access")
        ),
      connect: Effect.fn("LinearConnections.connect")(function* ({
        organizationId,
        userId,
        code,
        redirectUri,
      }: LinearConnectInput) {
        const tokens = yield* provider.exchange(code, redirectUri);
        const workspace = yield* provider.workspace(tokens.accessToken);
        const cells = yield* sealTokens(organizationId, tokens);
        yield* save({
          ...cells,
          linearOrganizationId: workspace.id,
          name: workspace.name,
          urlKey: workspace.urlKey,
          connectedBy: userId,
          connectedAt: new Date(yield* Clock.currentTimeMillis),
        }).pipe(Effect.tapError(() => provider.revoke(tokens.accessToken)));
        return workspace;
      }),
      disconnect: (organizationId) =>
        rowOf(db, organizationId).pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.void,
              onSome: (row) =>
                tokensOf(row).pipe(
                  Effect.flatMap(({ accessToken }) =>
                    provider.revoke(Redacted.make(accessToken))
                  ),
                  Effect.zipRight(
                    Effect.promise(() =>
                      db
                        .delete(linearConnection)
                        .where(ofOrganization(organizationId))
                    )
                  )
                ),
            })
          ),
          Effect.asVoid,
          Effect.withSpan("LinearConnections.disconnect")
        ),
      forget: (linearOrganizationId) =>
        Effect.promise(() =>
          db
            .delete(linearConnection)
            .where(
              eq(linearConnection.linearOrganizationId, linearOrganizationId)
            )
        ).pipe(Effect.asVoid, Effect.withSpan("LinearConnections.forget")),
      organizationsOf: (linearOrganizationId) =>
        Effect.promise(() =>
          db
            .select({ organizationId: linearConnection.organizationId })
            .from(linearConnection)
            .where(
              eq(linearConnection.linearOrganizationId, linearOrganizationId)
            )
        ).pipe(
          Effect.map((rows) =>
            rows.map(({ organizationId }) => organizationId)
          ),
          Effect.withSpan("LinearConnections.organizationsOf")
        ),
    });
  })
);
