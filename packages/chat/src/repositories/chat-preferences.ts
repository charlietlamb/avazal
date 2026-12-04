import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { advisoryXactLock } from "@avazal/db/advisory-lock";
import { Database } from "@avazal/db/client";
import { memberSettings } from "@avazal/db/schema";
import type {
  ChatPreferences,
  ChatPreferencesPatch,
} from "@avazal/schema/chat/messages/saved";
import { NoticeSettings } from "@avazal/schema/chat/notices/notice-settings";
import type { Session } from "@avazal/schema/principal";
import { and, eq } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Runtime, Schema } from "effect";
import { resolvePreferences } from "../domain/preference-merge";
import type { Db, Tx } from "./db/tx";
import { discardPendingNoticeOffers } from "./notices/notice-offers";
import { Preferences } from "./sealing/sealed-tables";

const sameNotificationPreferences = Schema.equivalence(
  Schema.Struct({
    desktopNotifications: Schema.Boolean,
    notifyAbout: Schema.String,
    threadReplies: Schema.Boolean,
    keywords: Schema.Array(Schema.String),
    showPreview: Schema.Boolean,
    notices: NoticeSettings,
  })
);

const lockPreferences = (tx: Tx, session: Session) =>
  advisoryXactLock(
    tx,
    `chat-preferences:${session.organizationId}:${session.userId}`,
    "hashtext"
  );

export interface ChatPreferencesStoreShape {
  readonly get: (session: Session) => Effect.Effect<ChatPreferences>;
  readonly set: (
    session: Session,
    patch: ChatPreferencesPatch
  ) => Effect.Effect<ChatPreferences>;
  readonly withCurrentNotificationPreferences: (
    session: Session,
    expected: ChatPreferences,
    write: (tx: Tx) => Effect.Effect<boolean>
  ) => Effect.Effect<boolean>;
}

export class ChatPreferencesStore extends Context.Tag(
  "@avazal/chat/ChatPreferencesStore"
)<ChatPreferencesStore, ChatPreferencesStoreShape>() {}

export const ChatPreferencesStoreLive = Layer.effect(
  ChatPreferencesStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const run = Runtime.runPromise(yield* Effect.runtime<never>());

    const storedFor = (source: Db | Tx, session: Session) =>
      Effect.gen(function* () {
        const rows = yield* Effect.promise(() =>
          source
            .select({
              organizationId: memberSettings.organizationId,
              userId: memberSettings.userId,
              chatPreferences: memberSettings.chatPreferences,
            })
            .from(memberSettings)
            .where(
              and(
                eq(memberSettings.organizationId, session.organizationId),
                eq(memberSettings.userId, session.userId)
              )
            )
        );
        const [row] = yield* sealed.open(Preferences, rows);
        return row?.chatPreferences ?? undefined;
      });

    const get = (session: Session) =>
      storedFor(db, session).pipe(
        Effect.map((stored) => resolvePreferences(stored)),
        Effect.withSpan("ChatPreferencesStore.get"),
        Effect.annotateLogs({ userId: session.userId })
      );

    const set = (session: Session, patch: ChatPreferencesPatch) =>
      Effect.gen(function* () {
        const updatedAt = new Date(yield* Clock.currentTimeMillis);
        return yield* Effect.promise(() =>
          db.transaction(async (tx) => {
            await lockPreferences(tx, session);
            const current = resolvePreferences(
              await run(storedFor(tx, session))
            );
            const preferences = resolvePreferences(current, patch);
            const [row] = await run(
              sealed.seal(Preferences, [
                {
                  organizationId: session.organizationId,
                  userId: session.userId,
                  chatPreferences: preferences,
                },
              ])
            );
            if (row !== undefined) {
              const values = {
                chatPreferences: row.chatPreferences,
                updatedAt,
              };
              await tx
                .insert(memberSettings)
                .values({ ...row, ...values, createdAt: updatedAt })
                .onConflictDoUpdate({
                  target: [
                    memberSettings.organizationId,
                    memberSettings.userId,
                  ],
                  set: values,
                });
              if (!sameNotificationPreferences(current, preferences)) {
                await discardPendingNoticeOffers(
                  tx,
                  session,
                  updatedAt.getTime()
                );
              }
            }
            return preferences;
          })
        );
      }).pipe(
        Effect.withSpan("ChatPreferencesStore.set"),
        Effect.annotateLogs({ userId: session.userId })
      );

    const withCurrentNotificationPreferences: ChatPreferencesStoreShape["withCurrentNotificationPreferences"] =
      (session, expected, write) =>
        Effect.promise(() =>
          db.transaction(async (tx) => {
            await lockPreferences(tx, session);
            const current = resolvePreferences(
              await run(storedFor(tx, session))
            );
            return (
              sameNotificationPreferences(current, expected) &&
              (await run(write(tx)))
            );
          })
        ).pipe(
          Effect.withSpan(
            "ChatPreferencesStore.withCurrentNotificationPreferences"
          )
        );

    return ChatPreferencesStore.of({
      get,
      set,
      withCurrentNotificationPreferences,
    });
  })
);
