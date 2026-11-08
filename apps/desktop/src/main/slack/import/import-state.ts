import type { SlackConnectionRef } from "@avazal/schema/chat/connections/connection-ref";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type {
  ImportBackfill,
  ImportPlanConversation,
} from "@avazal/schema/chat/messages/import";
import { Effect, Option, Ref, SubscriptionRef, SynchronizedRef } from "effect";
import type { ImportStatus } from "../transport/sync-error";

export interface ForwardProgress {
  readonly cursor: string;
  readonly newest: string | null;
  readonly oldest: string | null;
}

export interface Channel {
  readonly backfill: ImportBackfill;
  readonly before: string | null;
  readonly forward: ForwardProgress | null;
  readonly latest: string | null;
}

export interface ImportWorkspace {
  readonly channels: ReadonlyMap<string, Channel>;
  readonly connection: SlackConnectionRef;
  readonly memberId: ExternalId;
}

export const channelOf = (
  conversation: ImportPlanConversation,
  forward: ForwardProgress | null
): Channel => ({
  backfill: conversation.backfill,
  before: conversation.before,
  forward,
  latest: conversation.latest,
});

const without = <K, V>(map: ReadonlyMap<K, V>, key: K) => {
  const rest = new Map(map);
  rest.delete(key);
  return rest;
};

export const makeImportState = Effect.gen(function* () {
  const workspaces = yield* Ref.make<ReadonlyMap<string, ImportWorkspace>>(
    new Map()
  );
  const status = yield* SubscriptionRef.make<ReadonlyMap<string, ImportStatus>>(
    new Map()
  );
  const locks = yield* SynchronizedRef.make<
    ReadonlyMap<string, Effect.Semaphore>
  >(new Map());

  const workspace = (workspaceId: string) =>
    Effect.map(Ref.get(workspaces), (all) =>
      Option.fromNullable(all.get(workspaceId))
    );

  const put = (workspaceId: string, next: ImportWorkspace) =>
    Ref.update(workspaces, (all) => new Map(all).set(workspaceId, next));

  const forget = (workspaceId: string) =>
    Ref.update(workspaces, (all) => without(all, workspaceId));

  const updateChannel = (
    workspaceId: string,
    conversationId: string,
    update: (channel: Channel) => Channel
  ) =>
    Ref.update(workspaces, (all) => {
      const current = all.get(workspaceId);
      const channel = current?.channels.get(conversationId);
      if (current === undefined || channel === undefined) {
        return all;
      }
      return new Map(all).set(workspaceId, {
        ...current,
        channels: new Map(current.channels).set(
          conversationId,
          update(channel)
        ),
      });
    });

  const setStatus = (workspaceId: string, next: ImportStatus) =>
    SubscriptionRef.update(status, (current) =>
      current.get(workspaceId) === next
        ? current
        : new Map(current).set(workspaceId, next)
    );

  const drop = (workspaceId: string, next: ImportStatus) =>
    Effect.zipRight(forget(workspaceId), setStatus(workspaceId, next));

  const lock = (workspaceId: string, conversationId: string) => {
    const key = `${workspaceId}:${conversationId}`;
    return SynchronizedRef.modifyEffect(locks, (all) => {
      const existing = all.get(key);
      return existing === undefined
        ? Effect.map(
            Effect.makeSemaphore(1),
            (made) => [made, new Map(all).set(key, made)] as const
          )
        : Effect.succeed([existing, all] as const);
    });
  };

  return {
    drop,
    forget,
    lock,
    put,
    setStatus,
    statuses: status.changes,
    currentStatuses: SubscriptionRef.get(status),
    updateChannel,
    workspace,
  };
});

export type ImportState = Effect.Effect.Success<typeof makeImportState>;
