import {
  acceptSlackInboxDelivery,
  slackInboxDelivery,
} from "@avazal/chat/repositories/slack-delivery-ownership";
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
import { and, eq, sql } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Schema } from "effect";
import {
  type InboxKey,
  inboxIdentity,
  isRetained,
  leaseIsCurrent,
  makeInboxLeases,
  withinRetention,
} from "./native-slack-inbox-leases";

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
  readable: {
    where: withinRetention,
    canOpen: ({ receivedAt }, now) =>
      receivedAt instanceof Date && isRetained(receivedAt, now),
  },
  rowId: ["workspaceId", "deliveryId"],
  cells: { payload: Payload },
});
const makeStore = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  const { readLease, ...leases } = makeInboxLeases(db);

  const seen = Effect.fn("NativeSlackInboxStore.seen")(function* (
    key: InboxKey,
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
          exists: sql<boolean>`exists (${db.select({ id: nativeSlackInbox.deliveryId }).from(nativeSlackInbox).where(inboxIdentity(key))}) ${legacy}`,
        })
        .from(chatWorkspace)
        .where(eq(chatWorkspace.id, workspaceId))
    );
    return result?.exists === true;
  });

  const insert = Effect.fn("NativeSlackInboxStore.insert")(function* (
    key: InboxKey,
    payload: Payload
  ) {
    const [row] = yield* sealed.seal(SealedNativeSlackInbox, [
      { ...key, payload },
    ]);
    if (row === undefined) {
      return yield* Effect.dieMessage("Slack inbox payload was not sealed");
    }
    const at = new Date(yield* Clock.currentTimeMillis);
    return yield* Effect.promise(() =>
      db.transaction((tx) => acceptSlackInboxDelivery(tx, key, at, row.payload))
    );
  });

  const open = Effect.fn("NativeSlackInboxStore.open")(function* (
    key: InboxKey,
    leaseUntil: Date
  ) {
    const stored = yield* readLease(key, leaseUntil, true);
    if (!stored?.payload) {
      return;
    }
    const clock = yield* Clock.clockWith(Effect.succeed);
    const [row] = yield* sealed.open(
      SealedNativeSlackInbox,
      [{ ...key, payload: stored.payload }],
      () =>
        leaseIsCurrent(
          { ...stored, leaseUntil },
          clock.unsafeCurrentTimeMillis()
        )
    );
    return { payload: row?.payload, ciphertext: stored.payload };
  });

  const signedOwns = Effect.fn("NativeSlackInboxStore.signedOwns")(function* (
    key: InboxKey
  ) {
    const row = yield* Effect.promise(() => slackInboxDelivery(db, key));
    return row?.legacyOwned === false;
  });

  return { seen, signedOwns, insert, open, ...leases };
});

export class NativeSlackInboxStore extends Context.Tag(
  "@avazal/server/NativeSlackInboxStore"
)<NativeSlackInboxStore, Effect.Effect.Success<typeof makeStore>>() {}

export const NativeSlackInboxStoreLive = Layer.effect(
  NativeSlackInboxStore,
  makeStore
);
