import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import type { SearchParams } from "@avazal/schema/chat/api/search";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Option } from "effect";
import type { ChatChange } from "../../src/domain/changes";
import { searchPlan } from "../../src/domain/search/search-plan";
import { ChatLookups } from "../../src/repositories/chat-lookups";
import { ChatReads } from "../../src/repositories/chat-reads";
import { ChatDirectory } from "../../src/repositories/members/chat-directory";
import {
  ChatTestLive,
  conversation,
  joined,
  MAYA,
  ME,
  message,
  setUpWorkspace,
  upsert,
  x,
} from "../chat-fixtures";

const ENG = x("C0ENG");
const SALES = x("C0SALES");
const DM = x("D0MAYA");
const BOB = x("U0BOB");

const person = (
  externalId: typeof MAYA,
  name: string,
  displayName: string | null,
  deleted = false
): ChatChange => ({
  _tag: "MemberUpserted",
  member: {
    externalId,
    orgExternalId: null,
    kind: "person",
    name,
    displayName,
    title: null,
    email: null,
    avatarUrl: null,
    avatarImages: [],
    timeZone: null,
    pronouns: null,
    fields: [],
    status: null,
    deleted,
    guest: false,
    admin: false,
  },
});

const fromMe = { author: { _tag: "Member" as const, memberId: ME } };

const corpus: readonly ChatChange[] = [
  person(MAYA, "Maya Lin", null),
  person(BOB, "Bob Stone", "bobby"),
  conversation(ENG, { name: "engineering", topic: "Ship the harbor" }),
  conversation(SALES, { name: "sales", purpose: "Close deals" }),
  conversation(DM, { kind: "dm", name: null, dmMemberId: MAYA }),
  joined(ENG),
  joined(SALES),
  joined(DM),
  {
    _tag: "FileUpserted",
    file: {
      id: x("F0REPORT"),
      name: "Q3 harbor report.pdf",
      title: "Harbor numbers",
      mimeType: "application/pdf",
      fileType: "pdf",
      mode: "hosted",
      size: 1,
      imageSize: null,
      access: "ok",
      deletedAt: null,
    },
    source: { url: null, thumbUrl: null },
  },
  upsert(
    message("100", "export script for harbor", { fileIds: [x("F0REPORT")] }),
    ENG
  ),
  upsert(
    message("101", "harbor docs at https://docs.acme.com/start", fromMe),
    ENG
  ),
  upsert(message("102", "script export pending"), SALES),
  upsert(message("103", "harbormaster meeting"), DM),
  upsert(message("104", "nothing to see"), ENG),
  upsert(message("200", "budget review"), DM),
  upsert(message("201", "budget review"), SALES),
];

type Params = Partial<Omit<SearchParams, "workspaceId" | "q">>;

const searching = (owner: Session, workspaceId: ChatWorkspaceId) =>
  Effect.gen(function* () {
    const viewer = Option.getOrThrow(
      yield* (yield* ChatLookups).workspaceViewer(owner, workspaceId)
    );
    const directory = yield* ChatDirectory;
    return (q: string, params: Params = {}) =>
      directory.search(
        viewer,
        searchPlan({
          workspaceId,
          q,
          type: "messages",
          threads: false,
          sort: "newest",
          limit: 20,
          ...params,
        })
      );
  });

const conversationIdOf = (
  owner: Session,
  accountId: Parameters<
    Effect.Effect.Success<typeof ChatLookups>["conversationIds"]
  >[0],
  externalId: string
) =>
  Effect.gen(function* () {
    const ids = yield* (yield* ChatLookups).conversationIds(accountId, [
      externalId,
    ]);
    const id: ConversationId | undefined = ids.get(externalId);
    if (id === undefined) {
      return yield* Effect.dieMessage(`${externalId} for ${owner.userId}`);
    }
    return id;
  });

it.layer(ChatTestLive, 60_000)("chat search", (it) => {
  it.effect(
    "words, prefixes, phrases, exclusions, links and filters match after opening",
    () =>
      Effect.gen(function* () {
        const { owner, workspaceId, accountId, apply } =
          yield* setUpWorkspace("search");
        yield* apply(corpus);
        const sales = yield* conversationIdOf(owner, accountId, SALES);
        const search = yield* searching(owner, workspaceId);
        const ids = (q: string, params: Params = {}) =>
          Effect.map(search(q, params), (page) =>
            page.messages.map((hit) => hit.id)
          );
        expect({
          words: yield* ids("harbor export"),
          prefix: yield* ids("harb*"),
          phrase: yield* ids('"export script"'),
          excluded: yield* ids("harbor -export"),
          link: yield* ids("", { has: "link" }),
          typedLink: yield* ids("has:link harbor"),
          from: yield* ids("script", { from: MAYA }),
          inSales: yield* ids("script", { in: sales }),
          before: yield* ids("script", { before: new Date(101_000) }),
          filtersOnly: yield* ids("", { from: ME }),
        }).toEqual({
          words: [x("100")],
          prefix: [x("103"), x("101"), x("100")],
          phrase: [x("100")],
          excluded: [x("101")],
          link: [x("101")],
          typedLink: [x("101")],
          from: [x("102"), x("100")],
          inSales: [x("102")],
          before: [x("100")],
          filtersOnly: [x("101")],
        });
      })
  );

  it.effect(
    "a row whose search terms collide but whose text differs is dropped from results; word-only counts come from the index",
    () =>
      Effect.gen(function* () {
        const { owner, workspaceId, apply } = yield* setUpWorkspace("collide");
        yield* apply(corpus);
        const db = yield* Database;
        yield* Effect.promise(() =>
          db.execute(
            sql`UPDATE chat_messages SET search_terms = (SELECT search_terms FROM chat_messages WHERE workspace_id = ${workspaceId} AND external_id = '100') WHERE workspace_id = ${workspaceId} AND external_id = '104'`
          )
        );
        const page = yield* (yield* searching(owner, workspaceId))(
          "harbor export"
        );
        expect({
          ids: page.messages.map((hit) => hit.id),
          count: page.counts.messages,
        }).toEqual({ ids: [x("100")], count: 2 });
      })
  );

  it.effect(
    "relevance lifts the viewer's own conversations over newer ones",
    () =>
      Effect.gen(function* () {
        const { owner, workspaceId, apply } = yield* setUpWorkspace("rank");
        yield* apply(corpus);
        const search = yield* searching(owner, workspaceId);
        const order = (sort: "relevant" | "newest") =>
          Effect.map(search("budget", { sort }), (page) =>
            page.messages.map((hit) => hit.id)
          );
        expect([yield* order("relevant"), yield* order("newest")]).toEqual([
          [x("200"), x("201")],
          [x("201"), x("200")],
        ]);
      })
  );

  it.effect(
    "rounds continue past candidates that fail verification and counts stay bounded",
    () =>
      Effect.gen(function* () {
        const { owner, workspaceId, apply } = yield* setUpWorkspace("rounds");
        yield* apply([
          conversation(ENG, { name: "engineering" }),
          joined(ENG),
          ...["500", "501", "502"].map((id) =>
            upsert(message(id, "beta alpha gamma"), ENG)
          ),
          ...Array.from({ length: 450 }, (_, index) =>
            upsert(message(String(1000 + index), "alpha zeta beta"), ENG)
          ),
        ]);
        const search = yield* searching(owner, workspaceId);
        const phrase = yield* search('"beta alpha"');
        const exact = yield* search('"beta alpha" gamma');
        expect({
          ids: phrase.messages.map((hit) => hit.id),
          approximate: phrase.counts.messages,
          exact: [exact.messages.length, exact.counts.messages],
        }).toEqual({
          ids: [x("502"), x("501"), x("500")],
          approximate: 453,
          exact: [3, 3],
        });
      })
  );

  it.effect(
    "files match word starts and channels and people filter in memory",
    () =>
      Effect.gen(function* () {
        const { owner, workspaceId, apply } = yield* setUpWorkspace("side");
        yield* apply(corpus);
        const search = yield* searching(owner, workspaceId);
        const side = (q: string) =>
          Effect.map(search(q), (page) => ({
            files: page.files.map((hit) => hit.file.name),
            channels: page.channels.map((channel) => channel.name),
            people: page.people.map((member) => member.name),
          }));
        const reads = yield* ChatReads;
        const members = (q: string) =>
          Effect.map(reads.members(owner, workspaceId, q), (found) =>
            Option.getOrThrow(found).map((member) => member.name)
          );
        expect({
          repo: yield* side("repo"),
          port: yield* side("port"),
          harbor: yield* side("harbor"),
          ngine: yield* side("NGINE"),
          lin: yield* members("lin"),
          bobby: yield* members("bobb"),
          sto: yield* members("sto"),
          none: yield* members("tin"),
        }).toEqual({
          repo: { files: ["Q3 harbor report.pdf"], channels: [], people: [] },
          port: { files: [], channels: [], people: [] },
          harbor: {
            files: ["Q3 harbor report.pdf"],
            channels: ["engineering"],
            people: [],
          },
          ngine: { files: [], channels: ["engineering"], people: [] },
          lin: ["Maya Lin"],
          bobby: ["Bob Stone"],
          sto: ["Bob Stone"],
          none: [],
        });
      })
  );

  it.effect(
    "people search sees members renamed, added and deleted right after the sync writes them",
    () =>
      Effect.gen(function* () {
        const { owner, workspaceId, apply } = yield* setUpWorkspace("names");
        yield* apply(corpus);
        const search = yield* searching(owner, workspaceId);
        const reads = yield* ChatReads;
        const names = (q: string) =>
          Effect.all({
            members: Effect.map(reads.members(owner, workspaceId, q), (found) =>
              Option.getOrThrow(found).map((member) => member.name)
            ),
            people: Effect.map(search(q), (page) =>
              page.people.map((member) => member.name)
            ),
          });
        const before = yield* names("st");
        yield* apply([
          person(BOB, "Bob Steel", "bobby"),
          person(x("U0ZED"), "Zed Stern", null),
        ]);
        const renamed = yield* names("st");
        yield* apply([person(x("U0ZED"), "Zed Stern", null, true)]);
        expect([before, renamed, yield* names("st")]).toEqual([
          { members: ["Bob Stone"], people: ["Bob Stone"] },
          {
            members: ["Bob Steel", "Zed Stern"],
            people: ["Bob Steel", "Zed Stern"],
          },
          { members: ["Bob Steel"], people: ["Bob Steel"] },
        ]);
      })
  );
});
