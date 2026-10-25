import { ChatAccountsLive } from "@avazal/chat/chat-accounts";
import { ChatStoreLive } from "@avazal/chat/chat-store";
import { Database } from "@avazal/db/client";
import { member, user } from "@avazal/db/schema";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import type { Session } from "@avazal/schema/principal";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { seedChatFor } from "../src/dev/seed/chat/seed-chat";
import { apiClient, apiWithoutWorker } from "./api-client";
import { signUpWithSession, TEST_OUTBOX_CONFIG } from "./worker-harness";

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

const ownerOf = (slug: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* Effect.promise(() =>
      db
        .select({ userId: user.id, organizationId: member.organizationId })
        .from(user)
        .innerJoin(member, eq(member.userId, user.id))
        .where(eq(user.email, `${slug}@acme.test`))
    );
    if (row === undefined) {
      return yield* Effect.dieMessage(`no member for ${slug}`);
    }
    const owner: Session = row;
    return owner;
  });

export const signedInWithBoard = (slug: string) =>
  Effect.gen(function* () {
    const session = yield* signUpWithSession(slug);
    const owner = yield* ownerOf(slug);
    const seeded = yield* seedChatFor(owner, "canonical");
    const call = yield* apiClient(session);
    return { ...seeded, session, call };
  });

export const signedIn = (slug: string) =>
  Effect.gen(function* () {
    const session = yield* signUpWithSession(slug);
    return {
      owner: yield* ownerOf(slug),
      session,
      call: yield* apiClient(session),
    };
  });

interface SidebarRow {
  readonly conversation: { readonly id: string; readonly name: string | null };
}

type Call = Effect.Effect.Success<ReturnType<typeof apiClient>>;

export const conversationNamed = (
  call: Call,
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
