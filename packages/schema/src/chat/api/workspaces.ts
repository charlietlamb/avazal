import { Schema } from "effect";
import { ChatAccount, Workspace } from "../chat";
import { ChatProviderId } from "../ids";

export const SyncProgress = Schema.Struct({
  conversations: Schema.NonNegativeInt,
  backfilled: Schema.NonNegativeInt,
  complete: Schema.NonNegativeInt,
});

export const WorkspaceConnection = Schema.Struct({
  workspace: Workspace,
  account: ChatAccount,
  sync: Schema.NullOr(SyncProgress),
});
export type WorkspaceConnection = typeof WorkspaceConnection.Type;

export const ChatDisconnected = Schema.Struct({
  providerAccessRevoked: Schema.Boolean,
});
export type ChatDisconnected = typeof ChatDisconnected.Type;

export const ChatProviders = Schema.Struct({
  connectable: Schema.Array(ChatProviderId),
});
export type ChatProviders = typeof ChatProviders.Type;
