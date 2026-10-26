import type { Transient } from "@avazal/google-sync/errors";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { Context, Effect, Layer } from "effect";
import { BackfillStore } from "./backfill-store";
import { ChatJobs } from "./chat-jobs";

export interface ChatAccountControlShape {
  readonly reimport: (
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<void, Transient>;
}

export class ChatAccountControl extends Context.Tag(
  "@avazal/chat-sync/ChatAccountControl"
)<ChatAccountControl, ChatAccountControlShape>() {}

export const ChatAccountControlLive = Layer.effect(
  ChatAccountControl,
  Effect.gen(function* () {
    const backfills = yield* BackfillStore;
    const jobs = yield* ChatJobs;

    const reimport = (workspaceId: ChatWorkspaceId) =>
      backfills
        .reset(workspaceId)
        .pipe(
          Effect.zipRight(
            jobs.enqueue({ _tag: "ChatWorkspaceSync", workspaceId })
          ),
          Effect.withSpan("ChatAccountControl.reimport"),
          Effect.annotateLogs({ workspaceId })
        );

    return ChatAccountControl.of({ reimport });
  })
);
