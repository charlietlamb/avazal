import { ChatWorkspaces } from "@avazal/chat/repositories/sealing/sealed-tables";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatWorkspace } from "@avazal/db/schema";
import { inArray } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";

export class WorkspaceNames extends Context.Tag(
  "@avazal/ambient/WorkspaceNames"
)<
  WorkspaceNames,
  {
    readonly of: (
      workspaceIds: readonly string[]
    ) => Effect.Effect<ReadonlyMap<string, string>>;
  }
>() {}

export const WorkspaceNamesLive = Layer.effect(
  WorkspaceNames,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    return WorkspaceNames.of({
      of: (workspaceIds) =>
        workspaceIds.length === 0
          ? Effect.succeed(new Map())
          : Effect.promise(() =>
              db
                .select({ id: chatWorkspace.id, name: chatWorkspace.name })
                .from(chatWorkspace)
                .where(inArray(chatWorkspace.id, [...workspaceIds]))
            ).pipe(
              Effect.flatMap((rows) => sealed.open(ChatWorkspaces, rows)),
              Effect.map(
                (rows) => new Map(rows.map(({ id, name }) => [id, name]))
              ),
              Effect.withSpan("WorkspaceNames.of")
            ),
    });
  })
);
