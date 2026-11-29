import {
  ChatOrgs,
  ChatWorkspaces,
} from "@avazal/chat/repositories/sealing/sealed-tables";
import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import { chatOrg, chatWorkspace } from "@avazal/db/schema";
import { and, inArray } from "drizzle-orm";
import { type Context, Effect } from "effect";

export interface OwedPlaces {
  readonly domains: ReadonlyMap<string, string>;
  readonly orgNames: ReadonlyMap<string, string>;
}

export const orgKey = (workspaceId: string, orgExternalId: string) =>
  `${workspaceId}:${orgExternalId}`;

export const owedPlaces = (
  db: Context.Tag.Service<typeof Database>,
  sealed: Context.Tag.Service<typeof SealedTables>,
  workspaceIds: readonly string[],
  orgExternalIds: readonly string[]
) =>
  Effect.all(
    [
      Effect.promise(() =>
        db
          .select({
            id: chatWorkspace.id,
            name: chatWorkspace.name,
            domain: chatWorkspace.domain,
            iconUrl: chatWorkspace.iconUrl,
          })
          .from(chatWorkspace)
          .where(inArray(chatWorkspace.id, [...workspaceIds]))
      ).pipe(Effect.flatMap((rows) => sealed.open(ChatWorkspaces, rows))),
      orgExternalIds.length === 0
        ? Effect.succeed([])
        : Effect.promise(() =>
            db
              .select({
                workspaceId: chatOrg.workspaceId,
                externalId: chatOrg.externalId,
                name: chatOrg.name,
                domain: chatOrg.domain,
                iconUrl: chatOrg.iconUrl,
              })
              .from(chatOrg)
              .where(
                and(
                  inArray(chatOrg.workspaceId, [...workspaceIds]),
                  inArray(chatOrg.externalId, [...orgExternalIds])
                )
              )
          ).pipe(Effect.flatMap((rows) => sealed.open(ChatOrgs, rows))),
    ],
    { concurrency: "unbounded" }
  ).pipe(
    Effect.map(
      ([workspaces, orgs]): OwedPlaces => ({
        domains: new Map(
          workspaces.flatMap(({ id, domain }) =>
            domain === null ? [] : [[id, domain]]
          )
        ),
        orgNames: new Map(
          orgs.map(({ workspaceId, externalId, name }) => [
            orgKey(workspaceId, externalId),
            name,
          ])
        ),
      })
    )
  );
