import { Database } from "@avazal/db/client";
import { chatConversation } from "@avazal/db/schema";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { type DemoContext, minutesAgo } from "./context";

export const seedSlackImport = (context: DemoContext) =>
  Effect.gen(function* () {
    const db = yield* Database;
    yield* Effect.promise(() =>
      db
        .update(chatConversation)
        .set({
          backfillProgressAt: minutesAgo(context, 90),
          backfillCompletedAt: minutesAgo(context, 85),
        })
        .where(eq(chatConversation.workspaceId, context.chatWorkspaceId))
    );
  }).pipe(Effect.withSpan("DemoSeed.slackImport"));
