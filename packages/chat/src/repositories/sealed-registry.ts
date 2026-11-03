import type { AnySealedTable } from "@avazal/crypto/sealed-table";
import { Drafts } from "./chat-drafts";
import { Operations } from "./chat-operations";
import { Preferences } from "./chat-preferences";
import { ScheduledMetadata } from "./chat-scheduled-metadata";
import {
  ChatConversations,
  ChatFiles,
  ChatMembers,
  ChatMessages,
  ChatOrgs,
  ChatSidebarImports,
  ChatSidebarSections,
  ChatUsergroups,
  ChatWorkspaces,
} from "./sealed-tables";
import { TaskViews } from "./task-views";

export const ChatSealedTables: readonly AnySealedTable[] = [
  ChatMessages,
  ChatConversations,
  ChatMembers,
  ChatUsergroups,
  ChatFiles,
  ChatOrgs,
  ChatWorkspaces,
  ChatSidebarSections,
  ChatSidebarImports,
  Drafts,
  Preferences,
  ScheduledMetadata,
  Operations,
  TaskViews,
];
