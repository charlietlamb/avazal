import { chatConversation, chatWorkspace } from "@avazal/db/schema";
import { sql } from "drizzle-orm";

export const importable = sql<boolean>`(${chatConversation.importEnabled} or exists (
  select 1 from ${chatWorkspace}
  where ${chatWorkspace.id} = ${chatConversation.workspaceId}
    and ${chatWorkspace.importMode} = 'all'
))`;
