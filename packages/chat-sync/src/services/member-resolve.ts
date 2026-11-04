import type { ChatChange } from "@avazal/chat/changes";
import { ChatStore } from "@avazal/chat/chat-store";
import { referencedMemberIds } from "@avazal/chat/member-refs";
import { Database } from "@avazal/db/client";
import { chatMember, chatOrg } from "@avazal/db/schema";
import { type ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";
import { and, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";
import { Chunk, Context, Effect, Layer, Option } from "effect";
import { ChatJobs } from "./chat-jobs";
import { ProviderAccess, type SyncError } from "./provider-access";
import { SyncStore } from "./sync-store";

const BATCH = 25;

const hasCurrentAvatar = or(
  isNull(chatMember.avatarUrl),
  isNotNull(chatMember.avatarImages)
);
const LOOKUPS = 8;

export interface MemberResolveShape {
  readonly afterApply: (
    workspaceId: ChatWorkspaceId,
    changes: readonly ChatChange[]
  ) => Effect.Effect<void>;
  readonly request: (
    workspaceId: ChatWorkspaceId,
    memberIds: readonly string[]
  ) => Effect.Effect<number>;
  readonly resolve: (
    workspaceId: ChatWorkspaceId,
    memberIds: readonly ExternalId[]
  ) => Effect.Effect<void, SyncError>;
}

export class MemberResolve extends Context.Tag(
  "@avazal/chat-sync/MemberResolve"
)<MemberResolve, MemberResolveShape>() {}

export const MemberResolveLive = Layer.effect(
  MemberResolve,
  Effect.gen(function* () {
    const db = yield* Database;
    const store = yield* SyncStore;
    const access = yield* ProviderAccess;
    const chatStore = yield* ChatStore;
    const jobs = yield* ChatJobs;

    const missing = (
      workspaceId: ChatWorkspaceId,
      memberIds: readonly string[]
    ) => {
      const ids = [...new Set(memberIds)];
      if (ids.length === 0) {
        return Effect.succeed<readonly ExternalId[]>([]);
      }
      return Effect.promise(() =>
        db
          .select({ externalId: chatMember.externalId })
          .from(chatMember)
          .where(
            and(
              eq(chatMember.workspaceId, workspaceId),
              inArray(chatMember.externalId, ids),
              hasCurrentAvatar
            )
          )
      ).pipe(
        Effect.map((rows) => {
          const known = new Set(rows.map((row) => row.externalId));
          return ids
            .filter((id) => !known.has(id))
            .map((id) => ExternalId.make(id));
        })
      );
    };

    const missingOrgs = (
      workspaceId: ChatWorkspaceId,
      changes: readonly ChatChange[]
    ) => {
      const ids = [
        ...new Set(
          changes.flatMap((change) =>
            change._tag === "MemberUpserted" &&
            change.member.orgExternalId !== null
              ? [change.member.orgExternalId]
              : []
          )
        ),
      ];
      if (ids.length === 0) {
        return Effect.succeed<readonly ExternalId[]>([]);
      }
      return Effect.promise(() =>
        db
          .select({ externalId: chatOrg.externalId })
          .from(chatOrg)
          .where(
            and(
              eq(chatOrg.workspaceId, workspaceId),
              inArray(chatOrg.externalId, ids)
            )
          )
      ).pipe(
        Effect.map((rows) => {
          const known = new Set(rows.map((row) => row.externalId));
          return ids.filter((id) => !known.has(id));
        })
      );
    };

    const request = (
      workspaceId: ChatWorkspaceId,
      memberIds: readonly string[]
    ) =>
      Effect.gen(function* () {
        const unknown = yield* missing(workspaceId, memberIds);
        const batches = Chunk.chunksOf(Chunk.fromIterable(unknown), BATCH);
        yield* Effect.forEach(
          batches,
          (batch) =>
            jobs.enqueue({
              _tag: "ChatResolveMembers",
              workspaceId,
              memberIds: Chunk.toReadonlyArray(batch),
            }),
          { discard: true }
        );
        return unknown.length;
      }).pipe(
        Effect.catchTag("Transient", (error) =>
          Effect.logWarning("member resolve not enqueued").pipe(
            Effect.annotateLogs({ reason: error.reason }),
            Effect.as(0)
          )
        ),
        Effect.withSpan("MemberResolve.request"),
        Effect.annotateLogs({ workspaceId })
      );

    const afterApply = (
      workspaceId: ChatWorkspaceId,
      changes: readonly ChatChange[]
    ) => Effect.asVoid(request(workspaceId, referencedMemberIds(changes)));

    const resolve = (
      workspaceId: ChatWorkspaceId,
      memberIds: readonly ExternalId[]
    ) =>
      Effect.gen(function* () {
        const workspace = yield* store.workspace(workspaceId);
        const [account] = yield* store.activeAccounts(workspaceId);
        if (Option.isNone(workspace) || account === undefined) {
          return;
        }
        const unknown = yield* missing(workspaceId, memberIds);
        if (unknown.length === 0) {
          return;
        }
        const pages = yield* access.asAccount(
          workspace.value,
          account.id,
          (session) =>
            Effect.forEach(unknown, (id) => session.memberInfo(id), {
              concurrency: LOOKUPS,
            })
        );
        const changes = Option.match(pages, {
          onNone: () => [],
          onSome: (found) => found.flatMap((page) => page.changes),
        });
        yield* chatStore.apply(workspaceId, changes);
        const orgs = yield* missingOrgs(workspaceId, changes);
        const orgPages = yield* access.asAccount(
          workspace.value,
          account.id,
          (session) =>
            Effect.forEach(
              orgs,
              (orgId) =>
                session.teamInfo(orgId).pipe(
                  Effect.map((page) => page.changes),
                  Effect.catchTag("Transient", (error) =>
                    Effect.logWarning("member org skipped").pipe(
                      Effect.annotateLogs({ reason: error.reason }),
                      Effect.as([])
                    )
                  )
                ),
              { concurrency: LOOKUPS }
            )
        );
        yield* chatStore.apply(
          workspaceId,
          Option.getOrElse(orgPages, () => []).flat()
        );
        yield* Effect.logInfo("members resolved").pipe(
          Effect.annotateLogs({ requested: unknown.length })
        );
      }).pipe(
        Effect.withSpan("MemberResolve.resolve"),
        Effect.annotateLogs({ workspaceId })
      );

    return MemberResolve.of({ afterApply, request, resolve });
  })
);
