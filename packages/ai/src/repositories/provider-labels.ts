import { type SQLWrapper, sql } from "drizzle-orm";

export const isSent = (labels: SQLWrapper) => sql`'SENT' = ANY(${labels})`;

export const notDraft = (labels: SQLWrapper) =>
  sql`NOT ('DRAFT' = ANY(${labels}))`;

export const isInbound = (labels: SQLWrapper) =>
  sql`NOT (${labels} && ARRAY['SENT', 'DRAFT'])`;
