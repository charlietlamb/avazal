import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import type { Database } from "@avazal/db/client";
import { mailMessage, mailMessageBody } from "@avazal/db/schema";
import {
  bodyCells,
  messageCells,
  messageRowId,
} from "@avazal/mail/sealed-rows";
import { and, desc, eq, lt, ne, or, sql } from "drizzle-orm";

type Db = typeof Database.Service;

const OWNER_REPLY_CANDIDATES = 30;
const PAGE = 100;
const ROUNDS = 5;

export interface OwnerReply {
  readonly at: Date;
  readonly text: string;
  readonly threadId: string;
  readonly to: string;
}

interface Cursor {
  readonly at: Date;
  readonly id: string;
}

const sentPage = (
  db: Db,
  accountId: string,
  excludeThreadId: string,
  before: Cursor | undefined
) =>
  db
    .select({
      id: mailMessage.id,
      accountId: mailMessage.accountId,
      providerMessageId: mailMessage.providerMessageId,
      at: mailMessage.internalDate,
      threadId: mailMessage.threadId,
      toAddress: mailMessage.toAddress,
      headers: mailMessage.headers,
      sealedText: mailMessageBody.sealedText,
    })
    .from(mailMessage)
    .innerJoin(mailMessageBody, eq(mailMessageBody.messageId, mailMessage.id))
    .where(
      and(
        eq(mailMessage.accountId, accountId),
        ne(mailMessage.threadId, excludeThreadId),
        sql`'SENT' = ANY(${mailMessage.providerLabels})`,
        before === undefined
          ? undefined
          : or(
              lt(mailMessage.internalDate, before.at),
              and(
                eq(mailMessage.internalDate, before.at),
                lt(mailMessage.id, before.id)
              )
            )
      )
    )
    .orderBy(desc(mailMessage.internalDate), desc(mailMessage.id))
    .limit(PAGE);

type SentRow = Awaited<ReturnType<typeof sentPage>>[number];

const openReply = (keys: ScopeKeys, row: SentRow): OwnerReply[] => {
  const cells = messageCells.openSome(keys, messageRowId(row), {
    headers: row.headers,
    toAddress: row.toAddress,
  });
  if ((cells.headers["in-reply-to"] ?? "") === "") {
    return [];
  }
  return [
    {
      at: row.at,
      threadId: row.threadId,
      to: cells.toAddress,
      text: bodyCells.openSome(keys, row.id, { sealedText: row.sealedText })
        .sealedText,
    },
  ];
};

export const ownerReplies = async (
  db: Db,
  keys: ScopeKeys,
  accountId: string,
  excludeThreadId: string
): Promise<readonly OwnerReply[]> => {
  const replies: OwnerReply[] = [];
  let before: Cursor | undefined;
  for (let round = 0; round < ROUNDS; round += 1) {
    const rows = await sentPage(db, accountId, excludeThreadId, before);
    replies.push(...rows.flatMap((row) => openReply(keys, row)));
    const last = rows.at(-1);
    if (
      replies.length >= OWNER_REPLY_CANDIDATES ||
      last === undefined ||
      rows.length < PAGE
    ) {
      break;
    }
    before = { at: last.at, id: last.id };
  }
  return replies.slice(0, OWNER_REPLY_CANDIDATES);
};
