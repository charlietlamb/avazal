import { termsMatch } from "@avazal/crypto/blind-sql";
import { normalise } from "@avazal/crypto/normalise";
import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import {
  isBlankQuery,
  matchesQuery,
  parseSearchQuery,
  type SearchQuery,
} from "@avazal/crypto/search-query";
import {
  chatConversation,
  chatMembership,
  chatMessage,
  chatMessageFile,
  chatReaction,
} from "@avazal/db/schema";
import { plainText } from "@avazal/schema/chat-rich-text";
import { SearchHas } from "@avazal/schema/chat-search-api";
import {
  and,
  count,
  desc,
  eq,
  exists,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  type SQL,
  sql,
} from "drizzle-orm";
import { Schema } from "effect";
import { LINK_TAG, linkTags } from "../domain/link-tags";
import type { SearchPlan } from "../domain/search-plan";
import { rankByRelevance } from "../domain/search-rank";
import type { MessageRow } from "./rows";
import { messageCells, messageRowId } from "./sealed-rows";
import type { Db } from "./tx";
import type { Viewer } from "./viewer";

const CANDIDATES_PER_ROUND = 200;
const MAX_ROUNDS = 5;
const RELEVANT_POOL = 100;
const DIRECT_KINDS = ["dm", "group", "self"];
const isSearchHas = Schema.is(SearchHas);

interface Candidate {
  readonly kind: string;
  readonly message: MessageRow;
}

interface Hit {
  readonly message: MessageRow;
  readonly own: boolean;
  readonly sentAt: Date;
  readonly tokens: readonly string[];
}

export interface MessageSearch {
  readonly has: SearchPlan["has"];
  readonly plan: SearchPlan;
  readonly query: SearchQuery;
  readonly tags: readonly string[];
}

export const messageSearch = (plan: SearchPlan): MessageSearch => {
  const query = parseSearchQuery(plan.text);
  const typed = query.filters.has.find(isSearchHas) ?? null;
  const has = plan.has ?? typed;
  return { plan, query, has, tags: has === "link" ? [LINK_TAG] : [] };
};

const needsVerifying = (search: MessageSearch) =>
  !isBlankQuery(search.query) || search.tags.length > 0;

const isDirect = inArray(chatConversation.kind, DIRECT_KINDS);

const hasFilter = (has: SearchPlan["has"], db: Db): SQL | undefined => {
  switch (has) {
    case "pin":
      return eq(chatMessage.isPinned, true);
    case "file":
      return exists(
        db
          .select({ one: sql`1` })
          .from(chatMessageFile)
          .where(
            and(
              eq(chatMessageFile.conversationId, chatMessage.conversationId),
              eq(chatMessageFile.messageId, chatMessage.externalId)
            )
          )
      );
    case "reaction":
      return exists(
        db
          .select({ one: sql`1` })
          .from(chatReaction)
          .where(
            and(
              eq(chatReaction.conversationId, chatMessage.conversationId),
              eq(chatReaction.messageId, chatMessage.externalId)
            )
          )
      );
    default:
      return;
  }
};

const messageFilters = (
  db: Db,
  keys: ScopeKeys,
  viewer: Viewer,
  search: MessageSearch
) => {
  const { plan } = search;
  return and(
    eq(chatMembership.accountId, viewer.accountId),
    isNull(chatMembership.leftAt),
    eq(chatMessage.workspaceId, viewer.workspace.id),
    isNull(chatMessage.deletedAt),
    needsVerifying(search)
      ? termsMatch(keys, chatMessage.searchTerms, search.query, search.tags)
      : undefined,
    plan.conversationId === null
      ? undefined
      : eq(chatMessage.conversationId, plan.conversationId),
    plan.fromMemberId === null
      ? undefined
      : eq(chatMessage.authorExternalId, plan.fromMemberId),
    plan.after === null ? undefined : gte(chatMessage.sentAt, plan.after),
    plan.before === null ? undefined : lt(chatMessage.sentAt, plan.before),
    plan.threadsOnly ? isNotNull(chatMessage.threadRootId) : undefined,
    hasFilter(search.has, db)
  );
};

const candidatesFrom = (
  db: Db,
  where: SQL | undefined,
  after: MessageRow | undefined,
  limit: number
): Promise<readonly Candidate[]> =>
  db
    .select({ message: chatMessage, kind: chatConversation.kind })
    .from(chatMessage)
    .innerJoin(
      chatMembership,
      eq(chatMembership.conversationId, chatMessage.conversationId)
    )
    .innerJoin(
      chatConversation,
      eq(chatConversation.id, chatMessage.conversationId)
    )
    .where(
      and(
        where,
        after === undefined
          ? undefined
          : sql`(${chatMessage.sentAt}, ${chatMessage.externalId}, ${chatMessage.conversationId}) < (${after.sentAt}::timestamptz, ${after.externalId}, ${after.conversationId})`
      )
    )
    .orderBy(
      desc(chatMessage.sentAt),
      desc(chatMessage.externalId),
      desc(chatMessage.conversationId)
    )
    .limit(limit);

const verify = (
  keys: ScopeKeys,
  viewer: Viewer,
  search: MessageSearch,
  candidate: Candidate
): Hit | undefined => {
  const { message } = candidate;
  const { content } = messageCells.openSome(keys, messageRowId(message), {
    content: message.content,
  });
  const tokens = normalise(plainText(content));
  const verified =
    matchesQuery(tokens, search.query) &&
    search.tags.every((tag) => linkTags(content).includes(tag));
  return verified
    ? {
        message,
        tokens,
        sentAt: message.sentAt,
        own:
          DIRECT_KINDS.includes(candidate.kind) ||
          message.authorExternalId === viewer.memberId,
      }
    : undefined;
};

const verifiedHits = async (
  db: Db,
  keys: ScopeKeys,
  viewer: Viewer,
  search: MessageSearch,
  where: SQL | undefined,
  wanted: number
) => {
  const hits: Hit[] = [];
  let after: MessageRow | undefined;
  for (let round = 0; round < MAX_ROUNDS && hits.length < wanted; round += 1) {
    const candidates = await candidatesFrom(
      db,
      where,
      after,
      CANDIDATES_PER_ROUND
    );
    for (const candidate of candidates) {
      const hit = verify(keys, viewer, search, candidate);
      if (hit !== undefined) {
        hits.push(hit);
      }
    }
    after = candidates.at(-1)?.message;
    if (candidates.length < CANDIDATES_PER_ROUND) {
      break;
    }
  }
  return hits;
};

export const searchMessageRows = async (
  db: Db,
  keys: ScopeKeys,
  viewer: Viewer,
  search: MessageSearch
): Promise<readonly MessageRow[]> => {
  const { plan } = search;
  const where = and(
    messageFilters(db, keys, viewer, search),
    plan.scope === "direct" ? isDirect : undefined
  );
  if (!needsVerifying(search)) {
    const rows = await candidatesFrom(db, where, undefined, plan.limit);
    return rows.map((row) => row.message);
  }
  const relevant = plan.sort === "relevant";
  const hits = await verifiedHits(
    db,
    keys,
    viewer,
    search,
    where,
    relevant ? Math.max(plan.limit, RELEVANT_POOL) : plan.limit
  );
  const ordered = relevant ? rankByRelevance(hits, search.query) : hits;
  return ordered.slice(0, plan.limit).map((hit) => hit.message);
};

const countOf = (rows: readonly { direct: boolean; total: number }[]) => {
  const direct = rows.find((row) => row.direct)?.total ?? 0;
  const other = rows.find((row) => !row.direct)?.total ?? 0;
  return { messages: direct + other, dms: direct };
};

export const messageCounts = async (
  db: Db,
  keys: ScopeKeys,
  viewer: Viewer,
  search: MessageSearch
) => {
  const where = messageFilters(db, keys, viewer, search);
  const rows = await db
    .select({ direct: sql<boolean>`${isDirect}`, total: count() })
    .from(chatMessage)
    .innerJoin(
      chatMembership,
      eq(chatMembership.conversationId, chatMessage.conversationId)
    )
    .innerJoin(
      chatConversation,
      eq(chatConversation.id, chatMessage.conversationId)
    )
    .where(where)
    .groupBy(sql`1`);
  const approximate = countOf(rows);
  if (!needsVerifying(search) || approximate.messages > CANDIDATES_PER_ROUND) {
    return approximate;
  }
  const candidates = await candidatesFrom(
    db,
    where,
    undefined,
    CANDIDATES_PER_ROUND
  );
  const verified = candidates.filter(
    (candidate) => verify(keys, viewer, search, candidate) !== undefined
  );
  const dms = verified.filter((candidate) =>
    DIRECT_KINDS.includes(candidate.kind)
  ).length;
  return { messages: verified.length, dms };
};
