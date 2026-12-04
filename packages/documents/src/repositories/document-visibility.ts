import { ownedBy } from "@avazal/chat/repositories/db/viewer";
import { chatAccount, documentBinding } from "@avazal/db/schema";
import type { Member } from "@avazal/schema/principal";
import { and, eq, exists, type SQL } from "drizzle-orm";
import type { DocumentDatabase } from "../repository";

export const sourceSeenBy = (db: DocumentDatabase, viewer: Member): SQL =>
  exists(
    db
      .select({ id: chatAccount.id })
      .from(chatAccount)
      .where(
        and(
          ownedBy(viewer),
          eq(chatAccount.workspaceId, documentBinding.workspaceId)
        )
      )
  );
