import { contact } from "@avazal/db/schema";
import { and, eq, gt, isNotNull, or } from "drizzle-orm";
import type { Db } from "../types";

export const companyContactPage = (db: Db, after: string, limit: number) =>
  db
    .select({ id: contact.id })
    .from(contact)
    .where(
      and(
        gt(contact.id, after),
        or(eq(contact.internal, true), isNotNull(contact.company))
      )
    )
    .orderBy(contact.id)
    .limit(limit)
    .then((rows) => rows.map((row) => row.id));
