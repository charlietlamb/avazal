import type { ChatChange } from "@avazal/chat/domain/changes";
import { referencedMemberIds } from "@avazal/chat/domain/members/member-refs";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { type ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { Chunk, Clock, Context, Duration, Effect, Layer, Option } from "effect";
import { ChatJobs } from "../chat-jobs";
import { ProviderAccess, type SyncError } from "../connections/provider-access";
import { SyncStore } from "../sync-store";
import { DirectoryStore } from "./directory-store";

const BATCH = 25;

const LOOKUPS = 8;

const RESOLVED_TTL = Duration.minutes(10);

const RESOLVED_LIMIT = 50_000;

const resolvedKey = (workspaceId: ChatWorkspaceId, memberId: string) =>
  `${workspaceId}:${memberId}`;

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
    const queries = yield* DirectoryStore;
    const store = yield* SyncStore;
    const access = yield* ProviderAccess;
    const chatStore = yield* ChatStore;
    const jobs = yield* ChatJobs;

    const resolved = new Map<string, number>();

    const missing = (
      workspaceId: ChatWorkspaceId,
      memberIds: readonly string[]
    ) => {
      const ids = [...new Set(memberIds)];
      if (ids.length === 0) {
        return Effect.succeed<readonly ExternalId[]>([]);
      }
      return queries
        .knownMembers(workspaceId, ids)
        .pipe(
          Effect.map((known) =>
            ids.filter((id) => !known.has(id)).map((id) => ExternalId.make(id))
          )
        );
    };

    const missingCached = (
      workspaceId: ChatWorkspaceId,
      memberIds: readonly string[]
    ) =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const unchecked = memberIds.filter(
          (id) => (resolved.get(resolvedKey(workspaceId, id)) ?? 0) <= now
        );
        const unknown = yield* missing(workspaceId, unchecked);
        if (resolved.size > RESOLVED_LIMIT) {
          resolved.clear();
        }
        const expiresAt = now + Duration.toMillis(RESOLVED_TTL);
        for (const id of unchecked) {
          if (!unknown.includes(ExternalId.make(id))) {
            resolved.set(resolvedKey(workspaceId, id), expiresAt);
          }
        }
        return unknown;
      });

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
      return queries
        .knownOrgs(workspaceId, ids)
        .pipe(Effect.map((known) => ids.filter((id) => !known.has(id))));
    };

    const enqueueMissing = (
      workspaceId: ChatWorkspaceId,
      find: Effect.Effect<readonly ExternalId[]>
    ) =>
      Effect.gen(function* () {
        const unknown = yield* find;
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
    ) =>
      Effect.suspend(() => {
        for (const change of changes) {
          if (change._tag === "MemberUpserted") {
            resolved.delete(resolvedKey(workspaceId, change.member.externalId));
          }
        }
        return Effect.asVoid(
          enqueueMissing(
            workspaceId,
            missingCached(workspaceId, referencedMemberIds(changes))
          )
        );
      });

    const request = (
      workspaceId: ChatWorkspaceId,
      memberIds: readonly string[]
    ) => enqueueMissing(workspaceId, missing(workspaceId, memberIds));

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
