import { expect } from "bun:test";
import { indexedPrefix } from "@avazal/contracts/search/text";
import { Database } from "@avazal/db/client";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { and, type SQL, sql } from "drizzle-orm";
import { Effect, Option } from "effect";
import type { ChatChange } from "../../src/domain/changes";
import { searchPlan } from "../../src/domain/search/search-plan";
import { ChatLookups } from "../../src/repositories/chat-lookups";
import { ChatDirectory } from "../../src/repositories/members/chat-directory";
import {
  ChatTestLive,
  conversation,
  joined,
  message,
  setUpWorkspace,
  upsert,
  x,
} from "../chat-fixtures";
import {
  AUTHORS,
  CHANNELS,
  type CorpusMessage,
  corpusMessages,
  DIRECT,
  fold,
  seeded,
} from "./search-parity-corpus";
import {
  type ParityQuery,
  parityQueries,
  type QueryKind,
  type ReferenceQuery,
} from "./search-parity-queries";

const CORPUS_SIZE = 5200;
const BATCH = 400;
const EVERY_HIT = 100_000;
const DOCUMENTED_CANDIDATE_CAP = 1000;
const NEWEST = 50;

const member = (externalId: string): ChatChange => ({
  _tag: "MemberUpserted",
  member: {
    externalId: x(externalId),
    orgExternalId: null,
    kind: "person",
    name: `Person ${externalId}`,
    displayName: null,
    title: null,
    email: null,
    avatarUrl: null,
    avatarImages: [],
    timeZone: null,
    pronouns: null,
    fields: [],
    status: null,
    deleted: false,
    guest: false,
    admin: false,
  },
});

const setup: readonly ChatChange[] = [
  ...AUTHORS.map(member),
  ...CHANNELS.map((id) =>
    conversation(x(id), {
      kind: id.startsWith("G") ? "private" : "channel",
      name: id.toLowerCase(),
    })
  ),
  ...DIRECT.map((id) =>
    conversation(x(id), {
      kind: "dm",
      name: null,
      dmMemberId: x(`U0${id.slice(2)}`),
    })
  ),
  ...[...CHANNELS, ...DIRECT].map((id) => joined(x(id))),
];

const asChange = (row: CorpusMessage): ChatChange =>
  upsert(
    message(row.externalId, row.content, {
      sentAt: row.sentAt,
      author: { _tag: "Member", memberId: x(row.author) },
    }),
    x(row.conversation)
  );

const seedReference = (corpus: readonly CorpusMessage[]) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      await db.execute(
        sql`CREATE TABLE parity_reference (external_id text PRIMARY KEY, conversation text NOT NULL, author text NOT NULL, sent_at timestamptz NOT NULL, has_link boolean NOT NULL, folded text NOT NULL)`
      );
      const rows = corpus.map((row) => ({
        external_id: row.externalId,
        conversation: row.conversation,
        author: row.author,
        sent_at: row.sentAt.toISOString(),
        has_link: row.hasLink,
        folded: fold(row.text).join(" "),
      }));
      await db.execute(
        sql`INSERT INTO parity_reference SELECT * FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS r(external_id text, conversation text, author text, sent_at timestamptz, has_link boolean, folded text)`
      );
    })
  );

const lexeme = (word: string) => `'${word}'`;

const candidatePrefixes = (reference: ReferenceQuery) =>
  reference.prefixes.flatMap((prefix) => {
    const indexed = indexedPrefix(prefix);
    return indexed === null ? [] : [`${lexeme(indexed)}:*`];
  });

const tsquery = (terms: readonly string[]): SQL | undefined =>
  terms.length === 0
    ? undefined
    : sql`to_tsvector('simple', folded) @@ to_tsquery('simple', ${terms.join(" & ")})`;

const websearch = (reference: ReferenceQuery): SQL | undefined => {
  const text = [
    ...reference.words,
    ...reference.phrases
      .filter((phrase) => !phrase.prefixLast)
      .map((phrase) => `"${phrase.words.join(" ")}"`),
    ...reference.excluded.map((word) => `-${word}`),
  ].join(" ");
  return text === ""
    ? undefined
    : sql`to_tsvector('simple', folded) @@ websearch_to_tsquery('simple', ${text})`;
};

const prefixPhrase = (words: readonly string[]) =>
  `(${words
    .map((word, index) =>
      index === words.length - 1 ? `${lexeme(word)}:*` : lexeme(word)
    )
    .join(" <-> ")})`;

const prefixMatch = (reference: ReferenceQuery) =>
  tsquery([
    ...reference.prefixes.map((prefix) => `${lexeme(prefix)}:*`),
    ...reference.phrases
      .filter((phrase) => phrase.prefixLast)
      .map((phrase) => prefixPhrase(phrase.words)),
  ]);

const verifies = (reference: ReferenceQuery) =>
  reference.link ||
  reference.words.length > 0 ||
  reference.prefixes.length > 0 ||
  reference.phrases.length > 0 ||
  reference.excluded.length > 0;

const filterSql = (query: ParityQuery) =>
  and(
    query.filters.from === undefined
      ? undefined
      : sql`author = ${query.filters.from}`,
    query.filters.in === undefined
      ? undefined
      : sql`conversation = ${query.filters.in}`,
    query.filters.after === undefined
      ? undefined
      : sql`sent_at >= ${query.filters.after.toISOString()}::timestamptz`,
    query.filters.before === undefined
      ? undefined
      : sql`sent_at < ${query.filters.before.toISOString()}::timestamptz`,
    query.filters.has === "link" || query.reference.link
      ? sql`has_link`
      : undefined
  );

const referenceMatches = (query: ParityQuery) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const { reference } = query;
      const candidates =
        and(
          tsquery([
            ...reference.words.map(lexeme),
            ...candidatePrefixes(reference),
          ]),
          filterSql(query)
        ) ?? sql`true`;
      const verified =
        and(websearch(reference), prefixMatch(reference)) ?? sql`true`;
      const [matched, counted] = await Promise.all([
        db.execute<{ external_id: string; rank: number }>(
          sql`SELECT external_id, rank::int AS rank FROM (SELECT external_id, folded, row_number() OVER (ORDER BY sent_at DESC) AS rank FROM parity_reference WHERE ${candidates}) candidates WHERE ${verified} ORDER BY rank`
        ),
        db.execute<{ total: number }>(
          sql`SELECT count(*)::int AS total FROM parity_reference WHERE ${candidates}`
        ),
      ]);
      return {
        matches: matched.rows,
        capped:
          verifies(reference) &&
          (counted.rows[0]?.total ?? 0) > DOCUMENTED_CANDIDATE_CAP,
      };
    })
  );

const searching = (
  owner: Session,
  workspaceId: ChatWorkspaceId,
  conversationOf: (externalId: string) => ConversationId
) =>
  Effect.gen(function* () {
    const viewer = Option.getOrThrow(
      yield* (yield* ChatLookups).workspaceViewer(owner, workspaceId)
    );
    const directory = yield* ChatDirectory;
    return (query: ParityQuery, limit: number) =>
      Effect.map(
        directory.search(viewer, {
          ...searchPlan({
            workspaceId,
            q: query.text,
            type: "messages",
            threads: false,
            sort: "newest",
            limit: 20,
            from:
              query.filters.from === undefined
                ? undefined
                : x(query.filters.from),
            in:
              query.filters.in === undefined
                ? undefined
                : conversationOf(query.filters.in),
            after: query.filters.after,
            before: query.filters.before,
            has: query.filters.has,
          }),
          limit,
        }),
        (page) => page.messages.map((hit) => String(hit.id))
      );
  });

type Search = Effect.Effect.Success<ReturnType<typeof searching>>;

interface Outcome {
  readonly actual: readonly string[];
  readonly beyondCap: boolean;
  readonly capped: boolean;
  readonly expected: readonly string[];
  readonly query: ParityQuery;
}

const compare = (search: Search, query: ParityQuery) =>
  Effect.gen(function* () {
    const { matches, capped } = yield* referenceMatches(query);
    if (!capped) {
      const actual = yield* search(query, EVERY_HIT);
      return {
        query,
        capped,
        beyondCap: false,
        actual: actual.toSorted(),
        expected: matches.map((row) => row.external_id).toSorted(),
      } satisfies Outcome;
    }
    const actual = yield* search(query, NEWEST);
    const reachable = matches
      .filter((row) => row.rank <= DOCUMENTED_CANDIDATE_CAP)
      .slice(0, NEWEST)
      .map((row) => row.external_id);
    const beyondCap = reachable.length < Math.min(NEWEST, matches.length);
    return {
      query,
      capped,
      beyondCap,
      actual: beyondCap ? actual.slice(0, reachable.length) : actual,
      expected: reachable,
    } satisfies Outcome;
  });

const tally = (outcomes: readonly Outcome[]) => {
  const byKind = new Map<QueryKind, { queries: number; withHits: number }>();
  for (const { query, expected } of outcomes) {
    const entry = byKind.get(query.kind) ?? { queries: 0, withHits: 0 };
    byKind.set(query.kind, {
      queries: entry.queries + 1,
      withHits: entry.withHits + (expected.length > 0 ? 1 : 0),
    });
  }
  return Object.fromEntries(byKind);
};

const mismatchOf = ({ query, expected, actual }: Outcome) => ({
  kind: query.kind,
  text: query.text,
  filters: query.filters,
  expected: expected.length,
  actual: actual.length,
  missing: expected.filter((id) => !actual.includes(id)).slice(0, 5),
  extra: actual.filter((id) => !expected.includes(id)).slice(0, 5),
});

it.layer(ChatTestLive, 600_000)("search parity", (it) => {
  it.effect(
    "blind-index search returns the same messages as to_tsvector('simple') over the folded text",
    () =>
      Effect.gen(function* () {
        const random = seeded(20_261_025);
        const corpus = corpusMessages(random, CORPUS_SIZE);
        const queries = parityQueries(random, corpus);
        const { owner, workspaceId, accountId, apply } =
          yield* setUpWorkspace("parity");
        yield* apply(setup);
        for (let start = 0; start < corpus.length; start += BATCH) {
          yield* apply(corpus.slice(start, start + BATCH).map(asChange));
        }
        yield* seedReference(corpus);
        const ids = yield* (yield* ChatLookups).conversationIds(accountId, [
          ...CHANNELS,
          ...DIRECT,
        ]);
        const conversationOf = (externalId: string) => {
          const id = ids.get(externalId);
          if (id === undefined) {
            throw new Error(`no conversation ${externalId}`);
          }
          return id;
        };
        const search = yield* searching(owner, workspaceId, conversationOf);
        const outcomes = yield* Effect.forEach(queries, (query) =>
          compare(search, query)
        );
        const mismatches = outcomes
          .filter(
            ({ actual, expected }) => actual.join(",") !== expected.join(",")
          )
          .map(mismatchOf);
        const summary = {
          corpus: corpus.length,
          queries: outcomes.length,
          byKind: tally(outcomes),
          comparedOnNewest: outcomes.filter(({ capped }) => capped).length,
          beyondCap: outcomes.filter(({ beyondCap }) => beyondCap).length,
          comparedHits: outcomes.reduce(
            (sum, { expected }) => sum + expected.length,
            0
          ),
          mismatches: mismatches.length,
        };
        console.log(`search parity ${JSON.stringify(summary)}`);
        expect(mismatches).toEqual([]);
        expect(outcomes.length).toBe(252);
        expect(
          Object.entries(summary.byKind)
            .filter(([, { withHits }]) => withHits === 0)
            .map(([kind]) => kind)
        ).toEqual([]);
      })
  );
});
