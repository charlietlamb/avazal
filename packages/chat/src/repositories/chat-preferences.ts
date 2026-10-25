import { orgScope } from "@avazal/crypto/scope";
import { sealedTable } from "@avazal/crypto/sealed-table";
import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatPreferences } from "@avazal/db/schema";
import type {
  ChatPreferences,
  ChatPreferencesPatch,
} from "@avazal/schema/chat-saved";
import type { Session } from "@avazal/schema/principal";
import { and, eq } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Schema } from "effect";
import { resolvePreferences } from "../domain/preference-merge";

export const Preferences = sealedTable(chatPreferences, {
  scope: ["organizationId", orgScope],
  rowId: ["userId"],
  cells: { preferences: Schema.Unknown },
});

export interface ChatPreferencesStoreShape {
  readonly get: (session: Session) => Effect.Effect<ChatPreferences>;
  readonly set: (
    session: Session,
    patch: ChatPreferencesPatch
  ) => Effect.Effect<ChatPreferences>;
}

export class ChatPreferencesStore extends Context.Tag(
  "@avazal/chat/ChatPreferencesStore"
)<ChatPreferencesStore, ChatPreferencesStoreShape>() {}

export const ChatPreferencesStoreLive = Layer.effect(
  ChatPreferencesStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const storedFor = (session: Session) =>
      Effect.gen(function* () {
        const rows = yield* Effect.promise(() =>
          db
            .select()
            .from(chatPreferences)
            .where(
              and(
                eq(chatPreferences.userId, session.userId),
                eq(chatPreferences.organizationId, session.organizationId)
              )
            )
        );
        const [row] = yield* sealed.open(Preferences, rows);
        return row?.preferences;
      });

    const get = (session: Session) =>
      storedFor(session).pipe(
        Effect.map((stored) => resolvePreferences(stored)),
        Effect.withSpan("ChatPreferencesStore.get"),
        Effect.annotateLogs({ userId: session.userId })
      );

    const set = (session: Session, patch: ChatPreferencesPatch) =>
      Effect.gen(function* () {
        const updatedAt = new Date(yield* Clock.currentTimeMillis);
        const preferences = resolvePreferences(
          yield* storedFor(session),
          patch
        );
        const [row] = yield* sealed.seal(Preferences, [
          {
            userId: session.userId,
            organizationId: session.organizationId,
            preferences,
            updatedAt,
          },
        ]);
        if (row !== undefined) {
          yield* Effect.promise(() =>
            db
              .insert(chatPreferences)
              .values(row)
              .onConflictDoUpdate({
                target: [
                  chatPreferences.userId,
                  chatPreferences.organizationId,
                ],
                set: row,
              })
          );
        }
        return preferences;
      }).pipe(
        Effect.withSpan("ChatPreferencesStore.set"),
        Effect.annotateLogs({ userId: session.userId })
      );

    return ChatPreferencesStore.of({ get, set });
  })
);
