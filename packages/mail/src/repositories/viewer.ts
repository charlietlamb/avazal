import type { Database } from "@avazal/db/client";
import { mailAccount } from "@avazal/db/schema";
import type { Session } from "@avazal/schema/principal";
import { and, eq, ne } from "drizzle-orm";

type Db = typeof Database.Service;

export const ownedBy = (viewer: Session) =>
  and(
    eq(mailAccount.organizationId, viewer.organizationId),
    eq(mailAccount.userId, viewer.userId)
  );

export const viewerAccountIds = (db: Db, viewer: Session) =>
  db.select({ id: mailAccount.id }).from(mailAccount).where(ownedBy(viewer));

export const connectedViewerAccountIds = (db: Db, viewer: Session) =>
  db
    .select({ id: mailAccount.id })
    .from(mailAccount)
    .where(and(ownedBy(viewer), ne(mailAccount.status, "Disconnected")));
