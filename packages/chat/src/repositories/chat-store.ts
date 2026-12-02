import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { pgErrorCode } from "@avazal/db/pg-error";
import type { ChatFeedEvent } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import type { SQL } from "drizzle-orm";
import {
  Clock,
  Context,
  Data,
  Duration,
  Effect,
  identity,
  Layer,
  Option,
  Runtime,
} from "effect";
import type { ChatChange } from "../domain/changes";
import {
  type ApplyAccount,
  type ApplyContext,
  accountsByMember,
  loadAccounts,
  loadConversations,
} from "./apply/apply-context";
import { lockConversations, organizationOf } from "./apply/apply-locks";
import { markLiveMessages } from "./apply/apply-messages-live";
import { planSteps, runStep } from "./apply/apply-steps";
import { loadStoredRows } from "./apply/stored-rows";
import { type ChatDelivery, claimDelivery } from "./chat-deliveries";
import { appendChatEvents } from "./chat-events";
import type { Tx } from "./db/tx";
import { MemberNames, MemberNamesLive } from "./members/member-names";
import { WorkspaceOrgs, WorkspaceOrgsLive } from "./members/workspace-orgs";
import { commitLegacySlackDelivery } from "./slack-delivery-ownership";

export interface ApplyOptions {
  readonly accounts?: readonly ApplyAccount[];
  readonly conversations?: ReadonlyMap<string, ConversationId>;
  readonly delivery?: ChatDelivery & {
    readonly mode?: "direct" | "queued" | "inbox";
  };
  readonly live?: boolean;
  readonly organizationId?: string;
}

export interface Applied {
  readonly conversations: ReadonlyMap<string, ConversationId>;
}

export interface ChatStoreShape {
  readonly apply: (
    workspaceId: ChatWorkspaceId,
    changes: readonly ChatChange[],
    options?: ApplyOptions
  ) => Effect.Effect<Option.Option<Applied>>;
}

export class ChatStore extends Context.Tag("@avazal/chat/ChatStore")<
  ChatStore,
  ChatStoreShape
>() {}

class DeliveryAlreadyOwned extends Data.TaggedError("DeliveryAlreadyOwned") {}

const SLOW_APPLY = Duration.seconds(1);
const RETRIES = 2;
const RETRYABLE = new Set(["40001", "40P01", "23503"]);

const retryable = (error: unknown) => RETRYABLE.has(pgErrorCode(error) ?? "");

const legacySlackDelivery = (delivery: ApplyOptions["delivery"]) =>
  delivery?.provider === "slack" && delivery.mode !== "inbox"
    ? delivery
    : undefined;

const commitLegacy = async (
  tx: Tx,
  workspaceId: ChatWorkspaceId,
  delivery: NonNullable<ApplyOptions["delivery"]>,
  now: Date
) => {
  const committed = await commitLegacySlackDelivery(
    tx,
    { workspaceId, deliveryId: delivery.deliveryId },
    now,
    delivery.mode === "queued" ? "queued" : "direct"
  );
  if (!committed) {
    throw new DeliveryAlreadyOwned();
  }
};

const unchanged = (options: ApplyOptions): Option.Option<Applied> =>
  Option.some({ conversations: options.conversations ?? new Map() });

const tagCounts = (changes: readonly ChatChange[]) =>
  Array.from(
    Map.groupBy(changes, (change) => change._tag),
    ([tag, group]) => `${tag}:${group.length}`
  ).join(",");

export const ChatStoreLive = Layer.effect(
  ChatStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const run = Runtime.runPromise(yield* Effect.runtime<never>());
    const memberNames = yield* MemberNames;
    const workspaceOrgs = yield* WorkspaceOrgs;

    const contextFor = async (
      tx: Tx,
      workspaceId: ChatWorkspaceId,
      changes: readonly ChatChange[],
      options: ApplyOptions,
      scope: Pick<ApplyContext, "emit" | "now" | "organizationId">
    ): Promise<ApplyContext> => {
      const context = {
        ...scope,
        tx,
        workspaceId,
        run,
        sealed,
        conversations: await loadConversations(
          tx,
          workspaceId,
          changes,
          options.conversations
        ),
        accountsByMember: accountsByMember(
          options.accounts ?? (await loadAccounts(tx, workspaceId))
        ),
        freshMessages: new Set<string>(),
      };
      return { ...context, stored: await loadStoredRows(context, changes) };
    };

    const transact = (
      workspaceId: ChatWorkspaceId,
      changes: readonly ChatChange[],
      options: ApplyOptions,
      now: Date,
      announced: readonly SQL[]
    ) =>
      db.transaction(async (tx): Promise<Option.Option<Applied>> => {
        const { delivery } = options;
        const legacy = legacySlackDelivery(delivery);
        if (
          delivery !== undefined &&
          legacy === undefined &&
          !(await claimDelivery(tx, workspaceId, delivery, now))
        ) {
          return Option.none();
        }
        const commit = async (applied: Option.Option<Applied>) => {
          if (legacy !== undefined) {
            await commitLegacy(tx, workspaceId, legacy, now);
          }
          return applied;
        };
        if (changes.length === 0) {
          return commit(unchanged(options));
        }
        const organizationId =
          options.organizationId ?? (await organizationOf(tx, workspaceId));
        if (organizationId === undefined) {
          return Option.none();
        }
        await lockConversations(tx, workspaceId, changes);
        const events: ChatFeedEvent[] = [];
        const context = await contextFor(tx, workspaceId, changes, options, {
          organizationId,
          now,
          emit: (event) => events.push(event),
        });
        for (const step of planSteps(changes)) {
          await runStep(context, step);
        }
        if (options.live === true) {
          await markLiveMessages(context, changes);
        }
        await appendChatEvents(tx, context, events, now);
        for (const notice of announced) {
          await tx.execute(notice);
        }
        return commit(Option.some({ conversations: context.conversations }));
      });

    const attempt = (...args: Parameters<typeof transact>) =>
      Effect.tryPromise({ try: () => transact(...args), catch: identity });

    const apply = (
      workspaceId: ChatWorkspaceId,
      changes: readonly ChatChange[],
      options: ApplyOptions = {}
    ) =>
      Effect.gen(function* () {
        if (changes.length === 0 && options.delivery === undefined) {
          return unchanged(options);
        }
        const now = new Date(yield* Clock.currentTimeMillis);
        const members = changes.flatMap((change) =>
          change._tag === "MemberUpserted" ? [change.member] : []
        );
        const orgs = changes.flatMap((change) =>
          change._tag === "OrgUpserted" ? [change.org] : []
        );
        const announced = [
          ...memberNames.announce(
            workspaceId,
            members.map((member) => member.externalId)
          ),
          ...workspaceOrgs.announce(
            workspaceId,
            orgs.map((org) => org.externalId)
          ),
        ];
        const fresh = { delivery: options.delivery, live: options.live };
        const applied = yield* attempt(
          workspaceId,
          changes,
          options,
          now,
          announced
        ).pipe(
          Effect.catchIf(retryable, () =>
            attempt(workspaceId, changes, fresh, now, announced).pipe(
              Effect.retry({ times: RETRIES, while: retryable })
            )
          ),
          Effect.catchIf(
            (error) => error instanceof DeliveryAlreadyOwned,
            () => Effect.succeedNone
          ),
          Effect.orDie
        );
        if (Option.isNone(applied)) {
          return applied;
        }
        yield* memberNames.patch(
          workspaceId,
          members.flatMap(({ deleted, displayName, externalId, name }) =>
            deleted ? [] : [{ displayName, externalId, name }]
          ),
          members.flatMap((member) =>
            member.deleted ? [member.externalId] : []
          )
        );
        yield* workspaceOrgs.patch(workspaceId, orgs);
        return applied;
      }).pipe(
        Effect.timed,
        Effect.tap(([elapsed]) =>
          Duration.greaterThan(elapsed, SLOW_APPLY)
            ? Effect.logWarning("chat apply slow").pipe(
                Effect.annotateLogs({
                  millis: Math.round(Duration.toMillis(elapsed)),
                  tags: tagCounts(changes),
                  live: options.live === true,
                })
              )
            : Effect.void
        ),
        Effect.map(([, applied]) => applied),
        Effect.withSpan("ChatStore.apply"),
        Effect.annotateLogs({ workspaceId, changes: changes.length })
      );

    return ChatStore.of({ apply });
  })
).pipe(Layer.provide(Layer.merge(MemberNamesLive, WorkspaceOrgsLive)));
