import { ChatAccounts } from "@avazal/chat/chat-accounts";
import { ChatDeletion } from "@avazal/chat/chat-deletion";
import { ChatProviders } from "@avazal/chat/chat-provider";
import type { Transient } from "@avazal/google-sync/errors";
import type { ChatAccountId, ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { Context, Effect, Layer, Option } from "effect";
import { BackfillStore } from "./backfill-store";
import { ChatJobs } from "./chat-jobs";
import { ChatTokens } from "./chat-tokens";

export interface ChatAccountControlShape {
  readonly disconnect: (accountId: ChatAccountId) => Effect.Effect<void>;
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
    const providers = yield* ChatProviders;
    const accounts = yield* ChatAccounts;
    const tokens = yield* ChatTokens;
    const deletion = yield* ChatDeletion;
    const backfills = yield* BackfillStore;
    const jobs = yield* ChatJobs;

    const revokeAtProvider = (accountId: ChatAccountId) =>
      Effect.gen(function* () {
        const providerId = yield* accounts.providerOf(accountId);
        if (Option.isNone(providerId)) {
          return;
        }
        const provider = yield* providers.forProvider(providerId.value);
        const token = yield* tokens.accessToken(accountId);
        yield* provider.revoke(token);
      }).pipe(
        Effect.catchAll((error) =>
          Effect.logWarning("chat token revoke failed").pipe(
            Effect.annotateLogs({ reason: error._tag })
          )
        )
      );

    const disconnect = (accountId: ChatAccountId) =>
      revokeAtProvider(accountId).pipe(
        Effect.zipRight(deletion.revokeAccount(accountId)),
        Effect.asVoid,
        Effect.withSpan("ChatAccountControl.disconnect"),
        Effect.annotateLogs({ accountId })
      );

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

    return ChatAccountControl.of({ disconnect, reimport });
  })
);
