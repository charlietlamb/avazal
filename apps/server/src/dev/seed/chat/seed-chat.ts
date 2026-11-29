import type { ChatChange } from "@avazal/chat/domain/changes";
import { ChatAccounts } from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { Database } from "@avazal/db/client";
import { chatWorkspace } from "@avazal/db/schema";
import { mediaConversation } from "@avazal/fixtures/chat-board-media";
import { BOARD_ME, chatBoard } from "@avazal/fixtures/chat-boards";
import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import { Clock, Effect } from "effect";
import { demoBoard } from "../demo/slack/board";
import {
  refuseRealConnections,
  SANDBOX_CHAT_PROVIDER,
  sandboxChatWorkspaces,
} from "../sandbox-connections";
import { upsertIdentity } from "../test-org";
import { boardChanges } from "./board-changes";
import {
  BULK_CONVERSATIONS,
  bulkConversation,
  loadConversation,
  scrollConversation,
} from "./bulk";
import { heavyConversation } from "./heavy";

export const CHAT_SEED_MODES = [
  "canonical",
  "empty",
  "bulk",
  "load",
  "scroll",
  "media",
  "heavy",
  "demo",
] as const;
export type ChatSeedMode = (typeof CHAT_SEED_MODES)[number];

const APPLY_CHUNK = 4000;

const extraConversation = (
  mode: ChatSeedMode,
  now: Date,
  memberIds: readonly ExternalId[]
) => {
  if (mode === "media") {
    return mediaConversation(now, memberIds);
  }
  return mode === "heavy" ? heavyConversation(now, memberIds) : null;
};

const applyAll = (
  workspaceId: ChatWorkspaceId,
  changes: readonly ChatChange[]
) =>
  Effect.gen(function* () {
    const store = yield* ChatStore;
    for (let start = 0; start < changes.length; start += APPLY_CHUNK) {
      yield* store.apply(
        workspaceId,
        changes.slice(start, start + APPLY_CHUNK)
      );
    }
  });

export const seedChatFor = (owner: Session, mode: ChatSeedMode) =>
  Effect.gen(function* () {
    const now = new Date(yield* Clock.currentTimeMillis);
    const db = yield* Database;
    const board = mode === "demo" ? demoBoard(now) : chatBoard(now);
    yield* refuseRealConnections(owner.organizationId);
    yield* Effect.promise(() =>
      db
        .delete(chatWorkspace)
        .where(sandboxChatWorkspaces(owner.organizationId))
    );
    const accounts = yield* ChatAccounts;
    const workspaceId = yield* accounts.upsertWorkspace({
      organizationId: owner.organizationId,
      provider: SANDBOX_CHAT_PROVIDER,
      externalId: board.workspace.externalId,
      name: board.workspace.name,
      domain: board.workspace.domain,
      iconUrl: board.workspace.iconUrl,
      ownAppId: board.workspace.ownAppId,
      plan: board.workspace.plan,
      status: "live",
    });
    yield* accounts.upsertAccount({
      workspaceId,
      organizationId: owner.organizationId,
      userId: owner.userId,
      authAccountId: null,
      memberExternalId: BOARD_ME,
      scope: null,
    });
    if (mode === "empty") {
      return { owner, workspaceId, changes: 0 };
    }
    const members = board.members
      .filter((member) => member.kind === "person")
      .map((member) => member.externalId);
    const extra = extraConversation(mode, now, [BOARD_ME, ...members]);
    const changes = boardChanges(
      extra === null
        ? board
        : { ...board, conversations: [...board.conversations, extra] },
      now
    );
    yield* applyAll(workspaceId, changes);
    if (mode === "load") {
      yield* applyAll(workspaceId, loadConversation(BOARD_ME, members, now));
    }
    if (mode === "scroll") {
      yield* applyAll(
        workspaceId,
        scrollConversation([BOARD_ME, ...members], now)
      );
    }
    if (mode === "bulk") {
      for (let number = 1; number <= BULK_CONVERSATIONS; number += 1) {
        yield* applyAll(
          workspaceId,
          bulkConversation(BOARD_ME, members, number, now)
        );
      }
    }
    yield* Effect.logInfo("chat seeded").pipe(
      Effect.annotateLogs({
        organizationId: owner.organizationId,
        workspaceId,
        mode,
      })
    );
    return { owner, workspaceId, changes: changes.length };
  }).pipe(Effect.withSpan("DevSeed.seedChat"));

export const seedChat = (mode: ChatSeedMode) =>
  Effect.flatMap(Clock.currentTimeMillis, (now) =>
    Effect.flatMap(upsertIdentity(new Date(now)), (owner) =>
      seedChatFor(owner, mode)
    )
  );
