import type { AnySealedTable } from "@avazal/crypto/sealed-table";
import { Drafts } from "./chat-drafts";
import { Preferences } from "./chat-preferences";
import {
  ChatConversations,
  ChatFiles,
  ChatMembers,
  ChatMessages,
  ChatOrgs,
  ChatUsergroups,
  ChatWorkspaces,
} from "./sealed-tables";

export const ChatSealedTables: readonly AnySealedTable[] = [
  ChatMessages,
  ChatConversations,
  ChatMembers,
  ChatUsergroups,
  ChatFiles,
  ChatOrgs,
  ChatWorkspaces,
  Drafts,
  Preferences,
];
