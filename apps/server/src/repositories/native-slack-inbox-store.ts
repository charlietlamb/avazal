import { chatScope } from "@avazal/crypto/scopes/scope";
import { sealedTable } from "@avazal/crypto/sealing/sealed-table";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatDelivery,
  chatWorkspace,
  nativeSlackInbox,
} from "@avazal/db/schema";
import { SlackMessage } from "@avazal/schema/ambient/triggers/native-event";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { type ChatWorkspaceId, toWorkspaceId } from "@avazal/schema/chat/ids";
import { and, asc, eq, lte, sql } from "drizzle-orm";
import {
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";

const Selection = Schema.Struct({
  event: SlackMessage,
  revision: Schema.Int.pipe(Schema.positive()),
  triggerId: TriggerId,
});
export type SlackInboxSelection = typeof Selection.Type;

const Payload = Schema.Struct({
  rawBody: Schema.String,
  selections: Schema.Array(Selection),
});
type Payload = typeof Payload.Type;

export const SealedNativeSlackInbox = sealedTable(nativeSlackInbox, {
  scope: ["workspaceId", chatScope],
  rowId: ["workspaceId", "deliveryId"],
  cells: { payload: Payload },
});
interface Key {
  readonly deliveryId: string;
  readonly workspaceId: ChatWorkspaceId;
}

const BATCH = 16;
const LEASE = Duration.toMillis("2 minutes");

const identity = ({ workspaceId, deliveryId }: Key) =>
  and(
    eq(nativeSlackInbox.workspaceId, workspaceId),
    eq(nativeSlackInbox.deliveryId, deliveryId)
  );

const makeStore = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;

  const seen = Effect.fn("NativeSlackInboxStore.seen")(function* (
    key: Key,
    includeLegacy: boolean
  ) {
    const { workspaceId, deliveryId } = key;
    const legacy = includeLegacy
      ? sql`or exists (${db
          .select({ id: chatDelivery.deliveryId })
          .from(chatDelivery)
          .where(
            and(
              eq(chatDelivery.provider, "slack"),
              eq(chatDelivery.deliveryId, `${workspaceId}:${deliveryId}`)
            )
          )})`
      : sql.empty();
    const [result] = yield* Effect.promise(() =>
      db
        .select({
          exists: sql<boolean>`exists (${db.select({ id: nativeSlackInbox.deliveryId }).from(nativeSlackInbox).where(identity(key))}) ${legacy}`,
        })
        .from(chatWorkspace)
        .where(eq(chatWorkspace.id, workspaceId))
    );
    return result?.exists === true;
  });

  const insert = Effect.fn("NativeSlackInboxStore.insert")(function* (
    key: Key,
    payload: Payload
  ) {
    const at = new Date(yield* Clock.currentTimeMillis);
    const [row] = yield* sealed.seal(SealedNativeSlackInbox, [
      { ...key, payload },
    ]);
    if (row === undefined) {
      return yield* Effect.dieMessage("Slack inbox payload was not sealed");
    }
    const rows = yield* Effect.promise(() =>
      db
        .insert(nativeSlackInbox)
        .values({
          ...row,
          receivedAt: at,
          availableAt: at,
        })
        .onConflictDoNothing()
        .returning({ deliveryId: nativeSlackInbox.deliveryId })
    );
    return rows.length > 0;
  });

  const claim = Effect.fn("NativeSlackInboxStore.claim")(function* () {
    const now = yield* Clock.currentTimeMillis;
    const until = new Date(now + LEASE);
    const due = db.$with("due_native_slack").as(
      db
        .select({
          workspaceId: nativeSlackInbox.workspaceId,
          deliveryId: nativeSlackInbox.deliveryId,
        })
        .from(nativeSlackInbox)
        .where(lte(nativeSlackInbox.availableAt, new Date(now)))
        .orderBy(asc(nativeSlackInbox.availableAt))
        .limit(BATCH)
        .for("update", { skipLocked: true })
    );
    const rows = yield* Effect.promise(() =>
      db
        .with(due)
        .update(nativeSlackInbox)
        .set({ availableAt: until })
        .from(due)
        .where(
          and(
            eq(nativeSlackInbox.workspaceId, due.workspaceId),
            eq(nativeSlackInbox.deliveryId, due.deliveryId)
          )
        )
        .returning({
          workspaceId: nativeSlackInbox.workspaceId,
          deliveryId: nativeSlackInbox.deliveryId,
          leaseUntil: nativeSlackInbox.availableAt,
          payload: nativeSlackInbox.payload,
        })
    );
    return rows.map((row) => ({
      ...row,
      workspaceId: toWorkspaceId(row.workspaceId),
    }));
  });

  const open = Effect.fn("NativeSlackInboxStore.open")(function* (
    key: Key,
    payload: Uint8Array
  ) {
    const [row] = yield* sealed.open(SealedNativeSlackInbox, [
      { ...key, payload },
    ]);
    return Option.fromNullable(row?.payload);
  });

  const complete = Effect.fn("NativeSlackInboxStore.complete")(
    (key: Key, leaseUntil: Date) =>
      Effect.asVoid(
        Effect.promise(() =>
          db
            .update(nativeSlackInbox)
            .set({ availableAt: null, payload: null })
            .where(
              and(identity(key), eq(nativeSlackInbox.availableAt, leaseUntil))
            )
        )
      )
  );

  return { seen, insert, claim, open, complete };
});

export class NativeSlackInboxStore extends Context.Tag(
  "@avazal/server/NativeSlackInboxStore"
)<NativeSlackInboxStore, Effect.Effect.Success<typeof makeStore>>() {}

export const NativeSlackInboxStoreLive = Layer.effect(
  NativeSlackInboxStore,
  makeStore
);
