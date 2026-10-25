import { Database } from "@avazal/db/client";
import { chatPreferences } from "@avazal/db/schema";
import type {
  ChatPreferences,
  ChatPreferencesPatch,
} from "@avazal/schema/chat-saved";
import type { Session } from "@avazal/schema/mail";
import { eq } from "drizzle-orm";
import { Clock, Context, Effect, Layer } from "effect";
import { resolvePreferences } from "../domain/preference-merge";
import type { Db } from "./tx";

const storedFor = async (db: Db, session: Session) => {
  const [row] = await db
    .select({ preferences: chatPreferences.preferences })
    .from(chatPreferences)
    .where(eq(chatPreferences.userId, session.userId));
  return row?.preferences;
};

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

    const get = (session: Session) =>
      Effect.promise(async () =>
        resolvePreferences(await storedFor(db, session))
      ).pipe(
        Effect.withSpan("ChatPreferencesStore.get"),
        Effect.annotateLogs({ userId: session.userId })
      );

    const set = (session: Session, patch: ChatPreferencesPatch) =>
      Effect.gen(function* () {
        const updatedAt = new Date(yield* Clock.currentTimeMillis);
        return yield* Effect.promise(async () => {
          const preferences = resolvePreferences(
            await storedFor(db, session),
            patch
          );
          await db
            .insert(chatPreferences)
            .values({
              userId: session.userId,
              organizationId: session.organizationId,
              preferences,
              updatedAt,
            })
            .onConflictDoUpdate({
              target: chatPreferences.userId,
              set: { preferences, updatedAt },
            });
          return preferences;
        });
      }).pipe(
        Effect.withSpan("ChatPreferencesStore.set"),
        Effect.annotateLogs({ userId: session.userId })
      );

    return ChatPreferencesStore.of({ get, set });
  })
);
