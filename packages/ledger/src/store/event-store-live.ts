import { Keyring } from "@avazal/crypto/keys/keyring";
import { Cipher } from "@avazal/crypto/sealing/cipher";
import { Listener } from "@avazal/db-client/listener";
import { Config, Context, Effect, Layer, Stream } from "effect";
import { LedgerDatabase } from "../db/ledger-database";
import { makeAppend } from "./append";
import { filterOf, makeCursors, type Resume } from "./cursor";
import { EventStore } from "./event-store";
import { makeSearch } from "./search";
import { wordMatch } from "./search-words";
import { makeTail } from "./tail";
import { makeTimeline } from "./timeline";
import { Viewer, type ViewerShape } from "./viewer";
import { readWatermark } from "./watermark";
import { makeWork } from "./work";

const StoreConfig = Config.all({
  cursorKey: Config.redacted("LEDGER_CURSOR_KEY"),
  searchBoxMs: Config.integer("LEDGER_SEARCH_BOX_MS").pipe(
    Config.withDefault(80)
  ),
});

export const EventStoreLive = Layer.effect(
  EventStore,
  Effect.gen(function* () {
    const config = yield* StoreConfig;
    const db = yield* LedgerDatabase;
    const listener = yield* Listener;
    const services = Context.make(Cipher, yield* Cipher).pipe(
      Context.add(Keyring, yield* Keyring)
    );
    const crypto = Effect.provide(services);
    const cursors = makeCursors(config.cursorKey);
    const append = makeAppend(db);
    const timeline = makeTimeline(db);
    const work = makeWork(db);
    const search = makeSearch(db, config.searchBoxMs);
    const tail = makeTail(db, listener);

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
          crypto,
          Effect.withSpan("EventStore.append", { attributes: { orgId } })
        ),

      timeline: (query) =>
        Effect.gen(function* () {
          const viewer = yield* Viewer;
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
        }).pipe(crypto, Effect.withSpan("EventStore.timeline")),

      work: (query) =>
        Effect.gen(function* () {
          const viewer = yield* Viewer;
          const asOfSeq = yield* readWatermark(db, viewer.orgId);
          return yield* work({ orgId: viewer.orgId, asOfSeq }, query.ref);
        }).pipe(crypto, Effect.withSpan("EventStore.work")),

      search: (query) =>
        Effect.gen(function* () {
          const viewer = yield* Viewer;
          const resume = yield* resumeOf(viewer, query);
          const matches = yield* wordMatch(viewer.orgId, query.query);
          if (matches === undefined) {
            return { items: [], nextCursor: null };
          }
          const found = yield* search(
            { orgId: viewer.orgId, asOfSeq: resume.asOfSeq, matches, query },
            resume
          );
          return {
            items: found.items.map(({ event }) => event),
            nextCursor: signed(viewer, query, found.next),
            ...(found.truncated ? { older: "truncated" as const } : {}),
          };
        }).pipe(crypto, Effect.withSpan("EventStore.search")),

      tail: (afterSeq, format) =>
        Stream.unwrap(
          Effect.map(Viewer, (viewer) =>
            tail(viewer.orgId, afterSeq, format).pipe(
              Stream.provideSomeContext(services)
            )
          )
        ).pipe(Stream.withSpan("EventStore.tail")),
    });
  })
);
