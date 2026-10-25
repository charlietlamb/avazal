import { orgScope } from "@avazal/crypto/scope";
import { scopedKeyring } from "@avazal/crypto/scoped-keyring";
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
import { preferencesCells } from "./sealed-rows";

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
    const keyring = yield* scopedKeyring(orgScope);

    const storedFor = (session: Session) =>
      Effect.gen(function* () {
        const [row] = yield* Effect.promise(() =>
          db
            .select()
            .from(chatPreferences)
            .where(eq(chatPreferences.userId, session.userId))
        );
        if (row === undefined) {
          return;
        }
        const keys = yield* keyring.one(row.organizationId);
        return preferencesCells.open(keys, row.userId, row).preferences;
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
        const keys = yield* keyring.one(session.organizationId);
        const sealed = preferencesCells.seal(keys, session.userId, {
          preferences,
        });
        yield* Effect.promise(() =>
          db
            .insert(chatPreferences)
            .values({
              userId: session.userId,
              organizationId: session.organizationId,
              ...sealed,
              updatedAt,
            })
            .onConflictDoUpdate({
              target: chatPreferences.userId,
              set: {
                organizationId: session.organizationId,
                ...sealed,
                updatedAt,
              },
            })
        );
        return preferences;
      }).pipe(
        Effect.withSpan("ChatPreferencesStore.set"),
        Effect.annotateLogs({ userId: session.userId })
      );

    return ChatPreferencesStore.of({ get, set });
  })
);
