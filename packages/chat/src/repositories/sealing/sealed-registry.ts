import type { AnySealedTable } from "@avazal/crypto/sealing/sealed-table";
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
  Drafts,
  Operations,
  Preferences,
  ScheduledMetadata,
  TaskViews,
} from "./sealed-tables";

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
