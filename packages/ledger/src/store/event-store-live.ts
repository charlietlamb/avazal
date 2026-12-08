import { Listener } from "@avazal/db-client/listener";
import { isBlankQuery, parseSearchQuery } from "@avazal/search/search/query";
import { sql } from "drizzle-orm";
import { Config, Effect, Layer, Stream } from "effect";
import { LedgerDatabase } from "../db/ledger-database";
import { readKnownActors } from "../identity/match/store/roster";
import { makeAppend } from "./append";
import { filterOf, makeCursors, type Resume } from "./cursor";
import { makeEvent } from "./event-get";
import { EventStore } from "./event-store";
import { makeEventWorks } from "./event-works";
import { makeRefLabels } from "./ref-labels";
import { makeSearch } from "./search";
import { searchMatch } from "./search-keys";
import { makeStoreMethods } from "./store-methods";
import { makeTail } from "./tail";
import { readTailAfter } from "./tail-read";
import { makeTimeline } from "./timeline";
import { Viewer, type ViewerShape } from "./viewer";
import { audienceOf } from "./visible";
import { makeWatch } from "./watch";
import { readWatermark } from "./watermark";
import { makeWork } from "./work";
import { makeWorkList } from "./work-list";

const SEARCH_BOX_MS = 80;

export const makeEventStore = (searchBoxMs: number) =>
  Layer.effect(
    EventStore,
    Effect.gen(function* () {
      const cursors = makeCursors(yield* Config.redacted("LEDGER_CURSOR_KEY"));
      const db = yield* LedgerDatabase;
      const { asViewer, forOrg, services } =
        yield* makeStoreMethods("EventStore");
      const append = makeAppend(db);
      const timeline = makeTimeline(db);
      const event = makeEvent(db);
      const work = makeWork(db);
      const workList = makeWorkList(db);
      const search = makeSearch(db, searchBoxMs);
      const listener = yield* Listener;
      const tail = makeTail(db, listener);
      const watch = makeWatch(db, listener);
      const eventWorks = makeEventWorks(db);
      const refLabels = makeRefLabels(db);

      const resumeOf = (viewer: ViewerShape, query: { cursor?: string }) =>
        query.cursor === undefined
          ? Effect.map(
              readWatermark(db, viewer.orgId),
              (asOfSeq): Resume => ({ asOfSeq })
            )
          : cursors.open(query.cursor, viewer, filterOf(query));

      const signed = (viewer: ViewerShape, query: object, resume?: Resume) =>
        resume === undefined
          ? null
          : cursors.sign(viewer, filterOf(query), resume);

      return EventStore.of({
        append: (orgId, request) =>
          forOrg("append", orgId)(append(orgId, request)),

        timeline: (query) =>
          asViewer("timeline", (viewer) =>
            Effect.gen(function* () {
              const resume = yield* resumeOf(viewer, query);
              const page = yield* timeline(
                audienceOf(viewer),
                resume.asOfSeq,
                query,
                resume.position
              );
              return {
                items: page.items,
                nextCursor: signed(
                  viewer,
                  query,
                  page.next && { asOfSeq: resume.asOfSeq, position: page.next }
                ),
              };
            })
          ),

        event: (query) =>
          asViewer("event", (viewer) =>
            Effect.gen(function* () {
              const asOfSeq = yield* readWatermark(db, viewer.orgId);
              const scope = { ...audienceOf(viewer), asOfSeq };
              const found = yield* event(scope, query);
              const [labelled] = yield* refLabels(scope, [found]);
              return labelled ?? found;
            })
          ),

        work: (query) =>
          asViewer("work", (viewer) =>
            Effect.flatMap(readWatermark(db, viewer.orgId), (asOfSeq) =>
              work({ ...audienceOf(viewer), asOfSeq }, query)
            )
          ),

        workList: (query) =>
          asViewer("workList", (viewer) =>
            Effect.gen(function* () {
              const resume = yield* resumeOf(viewer, query);
              const page = yield* workList(
                audienceOf(viewer),
                resume.asOfSeq,
                query,
                resume.position
              );
              return {
                items: page.items,
                nextCursor: signed(
                  viewer,
                  query,
                  page.next && { asOfSeq: resume.asOfSeq, position: page.next }
                ),
              };
            })
          ),

        search: (query) =>
          asViewer("search", (viewer) =>
            Effect.gen(function* () {
              const terms = parseSearchQuery(query.query ?? "");
              if (query.query !== undefined && isBlankQuery(terms)) {
                return { items: [], nextCursor: null };
              }
              const resume = yield* resumeOf(viewer, query);
              const matches = isBlankQuery(terms)
                ? sql`true`
                : yield* searchMatch(viewer.orgId, terms);
              const audience = audienceOf(viewer);
              const { asOfSeq } = resume;
              const found = yield* search(
                { ...audience, asOfSeq, matches, query, terms },
                resume
              );
              const scope = { ...audience, asOfSeq };
              const items = yield* refLabels(
                scope,
                found.items.map(({ event }) => event)
              );
              return {
                items,
                nextCursor: signed(viewer, query, found.next),
                asOfSeq,
                works: yield* eventWorks(scope, items),
                ...(found.truncated ? { older: "truncated" as const } : {}),
              };
            })
          ),

        tailAfter: (afterSeq, limit, format, filter) =>
          asViewer("tailAfter", (viewer) =>
            Effect.gen(function* () {
              const page = yield* readTailAfter(
                { db, ...audienceOf(viewer), limit, format, filter },
                afterSeq
              );
              if (page.items.length === 0) {
                return page;
              }
              const asOfSeq = yield* readWatermark(db, viewer.orgId);
              const scope = { ...audienceOf(viewer), asOfSeq };
              return {
                ...page,
                items: yield* refLabels(scope, page.items),
                works: yield* eventWorks(scope, page.items),
              };
            })
          ),

        actors: () =>
          asViewer("actors", (viewer) =>
            Effect.flatMap(readWatermark(db, viewer.orgId), (asOfSeq) =>
              readKnownActors(db, { ...audienceOf(viewer), asOfSeq })
            )
          ),

        watch: (afterSeq, waitMs) =>
          asViewer("watch", (viewer) => watch(viewer.orgId, afterSeq, waitMs)),

        tail: (afterSeq, format) =>
          Stream.unwrap(
            Effect.map(Viewer, (viewer) =>
              tail(audienceOf(viewer), afterSeq, format).pipe(
                Stream.provideSomeContext(services),
                Stream.withSpan("EventStore.tail", {
                  attributes: { orgId: viewer.orgId },
                })
              )
            )
          ),
      });
    })
  );

export const EventStoreLive = makeEventStore(SEARCH_BOX_MS);
