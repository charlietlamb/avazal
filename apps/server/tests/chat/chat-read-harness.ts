import { ChatAccountsLive } from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatStoreLive } from "@avazal/chat/repositories/chat-store";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { Effect, Layer } from "effect";
import { seedChatFor } from "../../src/dev/seed/chat/seed-chat";
import { type ApiCall, apiClient, apiWithoutWorker } from "../api-client";
import { signUpAsOwner, TEST_OUTBOX_CONFIG } from "../worker/worker-harness";

export const ChatApiHarness = Layer.mergeAll(
  ChatAccountsLive,
  ChatStoreLive
).pipe(Layer.provideMerge(apiWithoutWorker()));

export const ChatSandboxHarness = Layer.mergeAll(
  ChatAccountsLive,
  ChatStoreLive
).pipe(
  Layer.provideMerge(apiWithoutWorker(TEST_OUTBOX_CONFIG, { enabled: true }))
);

export const signedInWithBoard = (slug: string) =>
  Effect.gen(function* () {
    const { session, owner } = yield* signUpAsOwner(slug);
    const seeded = yield* seedChatFor(owner, "canonical");
    const call = yield* apiClient(session);
    return { ...seeded, session, call };
  });

export const signedIn = (slug: string) =>
  Effect.gen(function* () {
    const { session, owner } = yield* signUpAsOwner(slug);
    return {
      owner,
      session,
      call: yield* apiClient(session),
    };
  });

interface SidebarRow {
  readonly conversation: { readonly id: string; readonly name: string | null };
}

export const conversationNamed = (
  call: ApiCall,
  workspaceId: ChatWorkspaceId,
  name: string
) =>
  Effect.gen(function* () {
    const sidebar = yield* call(`/v1/chat/sidebar?workspaceId=${workspaceId}`);
    const rows: readonly SidebarRow[] = sidebar.body.rows;
    const row = rows.find((candidate) => candidate.conversation.name === name);
    if (row === undefined) {
      return yield* Effect.dieMessage(`${name} missing`);
    }
    return row.conversation.id;
  });
