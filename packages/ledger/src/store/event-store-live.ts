import { isBlankQuery, parseSearchQuery } from "@avazal/contracts/search/query";
import { Keyring } from "@avazal/crypto/keys/keyring";
import { Cipher } from "@avazal/crypto/sealing/cipher";
import { Listener } from "@avazal/db-client/listener";
import { Config, Context, Effect, Layer, Stream } from "effect";
import { LedgerDatabase } from "../db/ledger-database";
import { makeAppend } from "./append";
import { filterOf, makeCursors, type Resume } from "./cursor";
import { EventStore } from "./event-store";
import { makeSearch } from "./search";
import { searchMatch } from "./search-keys";
import { makeTail } from "./tail";
import { makeTimeline } from "./timeline";
import { Viewer, type ViewerShape } from "./viewer";
import { readWatermark } from "./watermark";
import { makeWork } from "./work";

const SEARCH_BOX_MS = 80;

const spanOf = (name: string, orgId: string) =>
  Effect.withSpan(`EventStore.${name}`, { attributes: { orgId } });

export const makeEventStore = (searchBoxMs: number) =>
  Layer.effect(
    EventStore,
    Effect.gen(function* () {
      const cursors = makeCursors(yield* Config.redacted("LEDGER_CURSOR_KEY"));
      const db = yield* LedgerDatabase;
      const services = Context.make(Cipher, yield* Cipher).pipe(
        Context.add(Keyring, yield* Keyring)
      );
      const append = makeAppend(db);
      const timeline = makeTimeline(db);
      const work = makeWork(db);
      const search = makeSearch(db, searchBoxMs);
      const tail = makeTail(db, yield* Listener);

      const asViewer = <A, E, R>(
        name: string,
        body: (viewer: ViewerShape) => Effect.Effect<A, E, R>
      ) =>
        Effect.flatMap(Viewer, (viewer) =>
          body(viewer).pipe(
            Effect.provide(services),
            spanOf(name, viewer.orgId)
          )
        );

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
          append(orgId, request).pipe(
            Effect.provide(services),
            spanOf("append", orgId)
          ),

        timeline: (query) =>
          asViewer("timeline", (viewer) =>
            Effect.gen(function* () {
              const resume = yield* resumeOf(viewer, query);
              const page = yield* timeline(
                viewer.orgId,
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

        work: (query) =>
          asViewer("work", (viewer) =>
            Effect.flatMap(readWatermark(db, viewer.orgId), (asOfSeq) =>
              work({ orgId: viewer.orgId, asOfSeq }, query.ref)
            )
          ),

        search: (query) =>
          asViewer("search", (viewer) =>
            Effect.gen(function* () {
              const terms = parseSearchQuery(query.query);
              if (isBlankQuery(terms)) {
                return { items: [], nextCursor: null };
              }
              const resume = yield* resumeOf(viewer, query);
              const matches = yield* searchMatch(viewer.orgId, terms);
              const { orgId } = viewer;
              const { asOfSeq } = resume;
              const found = yield* search(
                { orgId, asOfSeq, matches, query, terms },
                resume
              );
              return {
                items: found.items.map(({ event }) => event),
                nextCursor: signed(viewer, query, found.next),
                ...(found.truncated ? { older: "truncated" as const } : {}),
              };
            })
          ),

        tail: (afterSeq, format) =>
          Stream.unwrap(
            Effect.map(Viewer, (viewer) =>
              tail(viewer.orgId, afterSeq, format).pipe(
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
