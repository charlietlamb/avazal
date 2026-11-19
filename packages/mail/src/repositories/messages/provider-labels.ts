import { type SQLWrapper, sql } from "drizzle-orm";

type ProviderLabel = "DRAFT" | "INBOX" | "SENT" | "SPAM" | "UNREAD";

export const hasLabel = (labels: SQLWrapper, label: ProviderLabel) =>
  sql`${sql.raw(`'${label}'`)} = ANY(${labels})`;

export const isSent = (labels: SQLWrapper) => hasLabel(labels, "SENT");

export const notDraft = (labels: SQLWrapper) =>
  sql`NOT (${hasLabel(labels, "DRAFT")})`;

export const outsideSpamAndTrash = (labels: SQLWrapper) =>
  sql`NOT (${labels} && ARRAY['SPAM', 'TRASH'])`;

export const isInbound = (labels: SQLWrapper) =>
  sql`NOT (${labels} && ARRAY['SENT', 'DRAFT'])`;

export const GMAIL_TAB_CATEGORIES = [
  "CATEGORY_PROMOTIONS",
  "CATEGORY_SOCIAL",
  "CATEGORY_UPDATES",
  "CATEGORY_FORUMS",
] as const;

export const isPrimary = (labels: SQLWrapper) =>
  sql`NOT (${labels} && ARRAY[${sql.raw(GMAIL_TAB_CATEGORIES.map((label) => `'${label}'`).join(", "))}])`;
