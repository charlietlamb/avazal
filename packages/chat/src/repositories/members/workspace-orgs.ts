import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatOrg } from "@avazal/db/schema";
import type { ChatOrg } from "@avazal/schema/chat/chat";
import { toExternalId } from "@avazal/schema/chat/ids";
import { and, eq, inArray } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import {
  type WorkspaceCache,
  WorkspaceCacheSyncLive,
  workspaceCache,
} from "../db/workspace-cache";
import { ChatOrgs } from "../sealing/sealed-tables";

export class WorkspaceOrgs extends Context.Tag("@avazal/chat/WorkspaceOrgs")<
  WorkspaceOrgs,
  WorkspaceCache<ChatOrg>
>() {}

const byName = (left: ChatOrg, right: ChatOrg) =>
  left.name.localeCompare(right.name);

export const WorkspaceOrgsLive = Layer.scoped(
  WorkspaceOrgs,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const cache = yield* workspaceCache("WorkspaceOrgs", (workspaceId, ids) =>
      Effect.promise(() =>
        db
          .select({
            workspaceId: chatOrg.workspaceId,
            externalId: chatOrg.externalId,
            name: chatOrg.name,
            domain: chatOrg.domain,
            iconUrl: chatOrg.iconUrl,
            isHome: chatOrg.isHome,
          })
          .from(chatOrg)
          .where(
            and(
              eq(chatOrg.workspaceId, workspaceId),
              ids && inArray(chatOrg.externalId, [...ids])
            )
          )
      ).pipe(
        Effect.flatMap((rows) => sealed.open(ChatOrgs, rows)),
        Effect.map((rows) =>
          rows.map(
            (row): ChatOrg => ({
              externalId: toExternalId(row.externalId),
              name: row.name,
              domain: row.domain,
              iconUrl: row.iconUrl,
              isHome: row.isHome,
            })
          )
        )
      )
    );
    return WorkspaceOrgs.of({
      ...cache,
      of: (workspaceId) =>
        Effect.map(cache.of(workspaceId), (orgs) => orgs.toSorted(byName)),
    });
  })
).pipe(Layer.provide(WorkspaceCacheSyncLive));
