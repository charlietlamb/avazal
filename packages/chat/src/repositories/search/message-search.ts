import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import {
  chatConversation,
  chatMembership,
  chatMessage,
  chatMessageFile,
  chatReaction,
} from "@avazal/db/schema";
import { SearchHas } from "@avazal/schema/chat/api/search";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import {
  isBlankQuery,
  parseSearchQuery,
  type SearchQuery,
} from "@avazal/schema/search/query";
import {
  indexedPrefix,
  isIndexedWord,
  normalise,
} from "@avazal/schema/search/text";
import {
  and,
  count,
  desc,
  eq,
  exists,
  getTableColumns,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  type SQL,
  sql,
} from "drizzle-orm";
import { Effect, Schema } from "effect";
import { LINK_TAG } from "../../domain/messages/link-tags";
import type { SearchPlan } from "../../domain/search/search-plan";
import { rankByRelevance } from "../../domain/search/search-rank";
import type { MessageRow } from "../db/rows";
import type { Db } from "../db/tx";
import type { Viewer } from "../db/viewer";
import { heldBy } from "../members/membership";
import { ChatMessages } from "../sealing/sealed-tables";
import { searchSignals, signalsFor } from "./search-signals";

const CANDIDATES_PER_ROUND = 200;
const FIRST_ROUND_SLACK = 10;
const MAX_CANDIDATES = 1000;
const RELEVANT_POOL = 100;
const DIRECT_KINDS = ["dm", "group", "self"];
const isSearchHas = Schema.is(SearchHas);
const { searchTerms: _searchTerms, ...messageColumns } =
  getTableColumns(chatMessage);

interface Candidate {
  readonly kind: string;
  readonly message: MessageRow;
}

interface Hit {
  readonly kind: string;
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
  readonly threads: boolean;
  readonly unresolved: boolean;
}

const THREAD = "thread";

const hasUnresolved = ({ filters }: SearchQuery) =>
  filters.from.length > 0 ||
  filters.in.length > 0 ||
  filters.before !== null ||
  filters.after !== null ||
  !filters.has.every(isSearchHas) ||
  filters.is.some((value) => value !== THREAD);

export const messageSearch = (plan: SearchPlan): MessageSearch => {
  const query = parseSearchQuery(plan.text);
  const typed = query.filters.has.find(isSearchHas) ?? null;
  const has = plan.has ?? typed;
  return {
    plan,
    query,
    has,
    tags: has === "link" ? [LINK_TAG] : [],
    threads: plan.threadsOnly || query.filters.is.includes(THREAD),
    unresolved: hasUnresolved(query),
  };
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
  sealed: typeof SealedTables.Service,
  viewer: Viewer,
  search: MessageSearch
) =>
  Effect.gen(function* () {
    const { plan } = search;
    return and(
      search.unresolved ? sql`false` : undefined,
      heldBy(viewer.accountId),
      eq(chatMessage.workspaceId, viewer.workspace.id),
      isNull(chatMessage.deletedAt),
      needsVerifying(search)
        ? yield* sealed.match(
            ChatMessages,
            viewer.workspace.id,
            search.query,
            search.tags
          )
        : undefined,
      plan.conversationId === null
        ? undefined
        : eq(chatMessage.conversationId, plan.conversationId),
      plan.fromMemberId === null
        ? undefined
        : eq(chatMessage.authorExternalId, plan.fromMemberId),
      plan.after === null ? undefined : gte(chatMessage.sentAt, plan.after),
      plan.before === null ? undefined : lt(chatMessage.sentAt, plan.before),
      search.threads ? isNotNull(chatMessage.threadRootId) : undefined,
      hasFilter(search.has, db)
    );
  });

const candidatesFrom = (
  db: Db,
  where: SQL | undefined,
  after: MessageRow | undefined,
  limit: number
): Promise<readonly Candidate[]> =>
  db
    .select({ message: messageColumns, kind: chatConversation.kind })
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
  sealed: typeof SealedTables.Service,
  viewer: Viewer,
  search: MessageSearch,
  candidates: readonly Candidate[]
): Effect.Effect<Hit[]> =>
  Effect.map(
    sealed.open(
      ChatMessages,
      candidates.map((candidate) => ({
        workspaceId: candidate.message.workspaceId,
        conversationId: candidate.message.conversationId,
        externalId: candidate.message.externalId,
        content: candidate.message.content,
        candidate,
      }))
    ),
    (opened) =>
      opened
        .filter((row) => ChatMessages.matches(row, search.query, search.tags))
        .map(({ candidate, content }) => ({
          kind: candidate.kind,
          message: candidate.message,
          tokens: normalise(plainText(content)),
          sentAt: candidate.message.sentAt,
          own:
            DIRECT_KINDS.includes(candidate.kind) ||
            candidate.message.authorExternalId === viewer.memberId,
        }))
  );

const indexIsInexact = ({ query, tags }: MessageSearch) =>
  tags.length > 0 ||
  query.phrases.length > 0 ||
  query.excluded.length > 0 ||
  query.prefixes.some((prefix) => indexedPrefix(prefix) !== prefix) ||
  !query.words.every(isIndexedWord);

const verifiedHits = (
  db: Db,
  sealed: typeof SealedTables.Service,
  viewer: Viewer,
  search: MessageSearch,
  where: SQL | undefined,
  wanted: number
) =>
  Effect.gen(function* () {
    const size = indexIsInexact(search)
      ? MAX_CANDIDATES
      : Math.min(CANDIDATES_PER_ROUND, wanted + FIRST_ROUND_SLACK);
    const candidates = yield* Effect.promise(() =>
      candidatesFrom(db, where, undefined, size)
    );
    const hits: Hit[] = [];
    for (
      let start = 0;
      start < candidates.length && hits.length < wanted;
      start += CANDIDATES_PER_ROUND
    ) {
      const round = candidates.slice(start, start + CANDIDATES_PER_ROUND);
      hits.push(...(yield* verify(sealed, viewer, search, round)));
    }
    const last = candidates.at(-1)?.message;
    if (
      hits.length >= wanted ||
      candidates.length < size ||
      last === undefined
    ) {
      return hits;
    }
    const rest = yield* Effect.promise(() =>
      candidatesFrom(db, where, last, MAX_CANDIDATES - size)
    );
    return [...hits, ...(yield* verify(sealed, viewer, search, rest))];
  });

export interface MessageRows {
  readonly more: boolean;
  readonly rows: readonly MessageRow[];
}

const pageOf = (rows: readonly MessageRow[], limit: number): MessageRows => ({
  rows: rows.slice(0, limit),
  more: rows.length > limit,
});

const ranked = (
  db: Db,
  viewer: Viewer,
  search: MessageSearch,
  hits: readonly Hit[]
) =>
  Effect.map(
    searchSignals(
      db,
      viewer,
      hits.map((hit) => hit.message)
    ),
    (signals) =>
      rankByRelevance(
        hits.map((hit) => ({ ...hit, ...signalsFor(signals, hit.message) })),
        search.query
      )
  );

export const searchMessageRows = (
  db: Db,
  sealed: typeof SealedTables.Service,
  viewer: Viewer,
  search: MessageSearch
): Effect.Effect<MessageRows> =>
  Effect.gen(function* () {
    const { plan } = search;
    const wanted = plan.limit + 1;
    const where = and(
      yield* messageFilters(db, sealed, viewer, search),
      plan.scope === "direct" ? isDirect : undefined
    );
    if (!needsVerifying(search)) {
      const rows = yield* Effect.promise(() =>
        candidatesFrom(db, where, undefined, wanted)
      );
      return pageOf(
        rows.map((row) => row.message),
        plan.limit
      );
    }
    const relevant = plan.sort === "relevant";
    const hits = yield* verifiedHits(
      db,
      sealed,
      viewer,
      search,
      where,
      relevant ? Math.max(wanted, RELEVANT_POOL) : wanted
    );
    const ordered = relevant ? yield* ranked(db, viewer, search, hits) : hits;
    return pageOf(
      ordered.map((hit) => hit.message),
      plan.limit
    );
  }).pipe(Effect.withSpan("searchMessageRows"));

const countOf = (rows: readonly { direct: boolean; total: number }[]) => {
  const direct = rows.find((row) => row.direct)?.total ?? 0;
  const other = rows.find((row) => !row.direct)?.total ?? 0;
  return { messages: direct + other, dms: direct };
};

export const messageCounts = (
  db: Db,
  sealed: typeof SealedTables.Service,
  viewer: Viewer,
  search: MessageSearch
) =>
  Effect.gen(function* () {
    const where = yield* messageFilters(db, sealed, viewer, search);
    const rows = yield* Effect.promise(() =>
      db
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
        .groupBy(sql`1`)
    );
    const approximate = countOf(rows);
    if (
      !indexIsInexact(search) ||
      approximate.messages > CANDIDATES_PER_ROUND
    ) {
      return approximate;
    }
    const candidates = yield* Effect.promise(() =>
      candidatesFrom(db, where, undefined, CANDIDATES_PER_ROUND)
    );
    const verified = yield* verify(sealed, viewer, search, candidates);
    const dms = verified.filter((hit) =>
      DIRECT_KINDS.includes(hit.kind)
    ).length;
    return { messages: verified.length, dms };
  });
