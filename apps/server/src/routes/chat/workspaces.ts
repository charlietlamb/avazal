import { ChatReads } from "@avazal/chat/chat-reads";
import { CurrentSession } from "@avazal/schema/mail";
import { HttpApiError } from "@effect/platform";
import { Effect } from "effect";

export const listChatWorkspaces = () =>
  Effect.gen(function* () {
    return yield* (yield* ChatReads).workspaces(yield* CurrentSession);
  }).pipe(Effect.withSpan("ChatWorkspacesApi.list"));

export const reimportChatWorkspace = () =>
  Effect.fail(new HttpApiError.NotFound()).pipe(
    Effect.withSpan("ChatWorkspacesApi.reimport")
  );

export const disconnectChatAccount = () =>
  Effect.fail(new HttpApiError.NotFound()).pipe(
    Effect.withSpan("ChatWorkspacesApi.disconnect")
  );
