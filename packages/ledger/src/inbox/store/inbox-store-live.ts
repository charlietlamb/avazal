import { Clock, Config, DateTime, Effect, Layer, Option } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { AskNotFound } from "../../schema/errors";
import type { AskId } from "../../schema/ids";
import { filterOf, makeCursors, type Resume } from "../../store/cursor";
import { makeStoreMethods, type Sealed } from "../../store/store-methods";
import type { ViewerShape } from "../../store/viewer";
import { audienceOf } from "../../store/visible";
import { readWatermark } from "../../store/watermark";
import type { WorkScope } from "../../store/work-repository";
import { InboxStore } from "../inbox-store";
import { countsOf, groupPage } from "../page";
import { withCauseRefs } from "./cause-refs-repository";
import { makeInboxItems } from "./inbox-items";
import {
  type Marker,
  writeKeep,
  writeMark,
  writeSeen,
} from "./marks-repository";
import { threadOf } from "./thread-repository";

const notFound = (ask: AskId) =>
  new AskNotFound({ ask, hint: "Pass an open ask addressed to you" });

const marked = (ask: AskId) => (written: number) =>
  written === 0 ? Effect.fail(notFound(ask)) : Effect.void;

export const InboxStoreLive = Layer.effect(
  InboxStore,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const cursors = makeCursors(yield* Config.redacted("LEDGER_CURSOR_KEY"));
    const { itemsOf, inWindow } = makeInboxItems(
      db,
      yield* Config.integer("INBOX_MAX_ASKS").pipe(Config.withDefault(500))
    );
    const { asViewer } = yield* makeStoreMethods("InboxStore");

    const scopeOf = (viewer: ViewerShape) =>
      Effect.map(
        readWatermark(db, viewer.orgId),
        (asOfSeq): WorkScope => ({ ...audienceOf(viewer), asOfSeq })
      );

    const markerOf = (viewer: ViewerShape) =>
      Effect.gen(function* () {
        const scope = yield* scopeOf(viewer);
        const now = new Date(yield* Clock.currentTimeMillis);
        return Option.map(
          Option.fromNullable(viewer.person),
          (person): Marker => ({ scope, person, now })
        );
      });

    const asPerson = <A, E>(
      name: string,
      ask: AskId,
      body: (marker: Marker) => Effect.Effect<A, E, Sealed>
    ) =>
      asViewer(name, (viewer) =>
        Effect.gen(function* () {
          const marker = yield* markerOf(viewer);
          if (Option.isNone(marker)) {
            return yield* Effect.fail(notFound(ask));
          }
          return yield* body(marker.value);
        })
      );

    return InboxStore.of({
      list: (query) =>
        asViewer("list", (viewer) =>
          Effect.gen(function* () {
            const filter = filterOf(query);
            const { asOfSeq, position }: Resume =
              query.cursor === undefined
                ? yield* scopeOf(viewer)
                : yield* cursors.open(query.cursor, viewer, filter);
            const scope = { ...audienceOf(viewer), asOfSeq };
            const shown = yield* inWindow(viewer, scope);
            const page = groupPage(shown, query.group, query.limit, position);
            return {
              items: yield* withCauseRefs(db, scope, page.items),
              counts: countsOf(shown),
              nextCursor: page.next
                ? cursors.sign(viewer, filter, { asOfSeq, position: page.next })
                : null,
            };
          })
        ),

      counts: asViewer("counts", (viewer) =>
        Effect.flatMap(scopeOf(viewer), (scope) =>
          Effect.map(inWindow(viewer, scope), countsOf)
        )
      ),

      get: (ask) =>
        asPerson("get", ask, ({ scope, person }) =>
          Effect.gen(function* () {
            const { asks, items } = yield* itemsOf(
              scope,
              person,
              { asks: [ask] },
              true
            );
            const [found] = asks;
            const [item] = items;
            if (found === undefined || item === undefined) {
              return yield* Effect.fail(notFound(ask));
            }
            const [[withRefs], thread] = yield* Effect.all(
              [
                withCauseRefs(db, scope, [item]),
                threadOf(db, scope, found.root),
              ],
              { concurrency: "unbounded" }
            );
            return { item: withRefs ?? item, ...thread };
          })
        ),

      mark: (input) =>
        asPerson("mark", input.ask, (marker) => {
          if (input.mark === "kept") {
            return Effect.gen(function* () {
              const {
                asks: [found],
                items: [item],
              } = yield* itemsOf(marker.scope, marker.person, {
                asks: [input.ask],
              });
              const cause = item?.cause;
              if (
                found === undefined ||
                item?.kind !== "reply" ||
                item.stage !== "done" ||
                cause?._tag !== "resolved" ||
                (cause.by === "answered" && cause.judged !== true) ||
                cause.event.seq !== input.keptSeq
              ) {
                return yield* Effect.fail(notFound(input.ask));
              }
              yield* writeKeep(
                db,
                marker,
                input.ask,
                cause.event,
                found.ask.event.seq
              ).pipe(Effect.flatMap(marked(input.ask)));
            });
          }
          return writeMark(db, marker, input.ask, {
            kind: input.mark,
            ...(input.until ? { until: DateTime.toDate(input.until) } : {}),
          }).pipe(Effect.flatMap(marked(input.ask)));
        }),

      unmark: (ask) =>
        asPerson("unmark", ask, (marker) =>
          writeMark(db, marker, ask, {}).pipe(Effect.flatMap(marked(ask)))
        ),

      seen: (asks) =>
        asViewer("seen", (viewer) =>
          Effect.flatMap(
            markerOf(viewer),
            Option.match({
              onNone: () => Effect.void,
              onSome: (marker) => Effect.asVoid(writeSeen(db, marker, asks)),
            })
          )
        ),
    });
  })
);
