import { ChatFiles } from "@avazal/chat/repositories/sealing/sealed-tables";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { accessGrant, chatAccount, chatFile } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import {
  type ChatWorkspaceId,
  type ExternalId,
  toExternalId,
} from "@avazal/schema/chat/ids";
import type { CanvasDocument } from "@avazal/schema/chat/surfaces";
import { and, desc, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";
import { Array as Arr, Effect, Option } from "effect";

export interface CanvasScope {
  readonly fileId: ExternalId;
  readonly organizationId: string;
  readonly workspaceId: ChatWorkspaceId;
}

export interface CanvasGrant {
  readonly grantedBy: string | null;
  readonly id: string;
  readonly level: string;
  readonly linkTokenHash: string | null;
}

export interface CanvasSnapshot {
  readonly editedAt: Date | null;
  readonly editedBy: ExternalId | null;
  readonly html: string;
  readonly snapshotAt: Date;
}

export interface SharerAccount {
  readonly memberExternalId: string;
  readonly userId: string;
}

const traced = tracedQuery("CanvasSnapshots");

const fileIs = (scope: CanvasScope) =>
  and(
    eq(chatFile.workspaceId, scope.workspaceId),
    eq(chatFile.externalId, scope.fileId),
    eq(chatFile.organizationId, scope.organizationId)
  );

export const makeCanvasSnapshotRows = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;

  const liveCanvasGrants = (scope: CanvasScope) =>
    traced("liveGrants")(() =>
      db
        .select({
          id: accessGrant.id,
          grantedBy: accessGrant.grantedBy,
          level: accessGrant.level,
          linkTokenHash: accessGrant.linkTokenHash,
        })
        .from(accessGrant)
        .where(
          and(
            eq(accessGrant.organizationId, scope.organizationId),
            eq(accessGrant.chatWorkspaceId, scope.workspaceId),
            eq(accessGrant.chatFileId, scope.fileId),
            isNull(accessGrant.chatItemId),
            isNull(accessGrant.revokedAt)
          )
        )
        .orderBy(desc(accessGrant.createdAt))
    ).pipe(Effect.map((rows): readonly CanvasGrant[] => rows));

  const sharerAccounts = (
    workspaceId: ChatWorkspaceId,
    userIds: readonly string[],
    memberExternalId: Option.Option<string>
  ) => {
    const matches = [
      ...(Arr.isNonEmptyReadonlyArray(userIds)
        ? [inArray(chatAccount.userId, [...userIds])]
        : []),
      ...Option.match(memberExternalId, {
        onNone: () => [],
        onSome: (id) => [eq(chatAccount.memberExternalId, id)],
      }),
    ];
    return Arr.isNonEmptyReadonlyArray(matches)
      ? traced("sharers")(() =>
          db
            .select({
              userId: chatAccount.userId,
              memberExternalId: chatAccount.memberExternalId,
            })
            .from(chatAccount)
            .where(
              and(
                eq(chatAccount.workspaceId, workspaceId),
                eq(chatAccount.status, "active"),
                or(...matches)
              )
            )
        ).pipe(Effect.map((rows): readonly SharerAccount[] => rows))
      : Effect.succeed<readonly SharerAccount[]>([]);
  };

  const load = (scope: CanvasScope) =>
    traced("load")(() =>
      db
        .select({
          workspaceId: chatFile.workspaceId,
          externalId: chatFile.externalId,
          canvasHtml: chatFile.canvasHtml,
          canvasEditedAt: chatFile.canvasEditedAt,
          canvasEditedBy: chatFile.canvasEditedBy,
          canvasSyncedAt: chatFile.canvasSyncedAt,
        })
        .from(chatFile)
        .where(and(fileIs(scope), isNotNull(chatFile.canvasSyncedAt)))
    ).pipe(
      Effect.flatMap((rows) => sealed.open(ChatFiles, rows)),
      Effect.map(
        Arr.findFirst(
          (row): Option.Option<CanvasSnapshot> =>
            row.canvasHtml === null || row.canvasSyncedAt === null
              ? Option.none()
              : Option.some({
                  html: row.canvasHtml,
                  editedAt: row.canvasEditedAt,
                  editedBy:
                    row.canvasEditedBy === null
                      ? null
                      : toExternalId(row.canvasEditedBy),
                  snapshotAt: row.canvasSyncedAt,
                })
        )
      )
    );

  const write = (scope: CanvasScope, canvas: CanvasDocument, now: Date) =>
    Effect.gen(function* () {
      const [cells] = yield* sealed.seal(ChatFiles, [
        {
          workspaceId: scope.workspaceId,
          externalId: scope.fileId,
          canvasHtml: canvas.html,
        },
      ]);
      yield* traced("write")(() =>
        db
          .update(chatFile)
          .set({
            canvasHtml: cells?.canvasHtml ?? null,
            canvasEditedAt: canvas.editedAt,
            canvasEditedBy: canvas.editedBy,
            canvasSyncedAt: now,
          })
          .where(fileIs(scope))
      );
    });

  const clear = (scope: CanvasScope) =>
    traced("clear")(() =>
      db
        .update(chatFile)
        .set({
          canvasHtml: null,
          canvasEditedAt: null,
          canvasEditedBy: null,
          canvasSyncedAt: null,
        })
        .where(and(fileIs(scope), isNotNull(chatFile.canvasSyncedAt)))
    ).pipe(Effect.asVoid);

  const snapshotted = (scope: CanvasScope) =>
    traced("snapshotted")(() =>
      db
        .select({ fileId: chatFile.externalId })
        .from(chatFile)
        .where(and(fileIs(scope), isNotNull(chatFile.canvasSyncedAt)))
    ).pipe(Effect.map(Arr.isNonEmptyReadonlyArray));

  return {
    clear,
    liveCanvasGrants,
    load,
    sharerAccounts,
    snapshotted,
    write,
  };
});
