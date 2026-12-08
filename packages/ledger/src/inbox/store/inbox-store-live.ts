import { Clock, Config, DateTime, Effect, Layer, Option } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { AskNotFound } from "../../schema/errors";
import type { AskId } from "../../schema/ids";
import { makeCursors, type Resume } from "../../store/cursor";
import { makeStoreMethods, type Sealed } from "../../store/store-methods";
import type { ViewerShape } from "../../store/viewer";
import { audienceOf } from "../../store/visible";
import { readWatermark } from "../../store/watermark";
import type { WorkScope } from "../../store/work-repository";
import { makeApprovalItems } from "../approval-items";
import { InboxStore } from "../inbox-store";
import { inboxCursor } from "../list-cursor";
import { countsOf, groupPage } from "../page";
import { PendingApprovals } from "../pending-approvals";
import { withCauseRefs } from "./cause-refs-repository";
import { makeInboxItems } from "./inbox-items";
import { type Marker, writeMark, writeSeen } from "./marks-repository";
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
    const limit = yield* Config.integer("INBOX_MAX_ASKS").pipe(
      Config.withDefault(500)
    );
    const approvals = makeApprovalItems(
      yield* Effect.serviceOption(PendingApprovals)
    );
    const { itemsOf, inWindow } = makeInboxItems(db, limit);
    const shownFor = (viewer: ViewerShape, scope: WorkScope, before?: number) =>
      Effect.all([inWindow(viewer, scope), approvals.read(viewer, before)], {
        concurrency: "unbounded",
      }).pipe(
        Effect.map(([shown, pending]) => ({
          ...shown,
          items: [...shown.items, ...pending.map(({ item }) => item)],
          blockers: new Set(
            pending.flatMap(({ blocker, item }) => (blocker ? [item.ask] : []))
          ),
        }))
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
      body: (marker: Marker, viewer: ViewerShape) => Effect.Effect<A, E, Sealed>
    ) =>
      asViewer(name, (viewer) =>
        Effect.gen(function* () {
          const marker = yield* markerOf(viewer);
          if (Option.isNone(marker)) {
            return yield* Effect.fail(notFound(ask));
          }
          return yield* body(marker.value, viewer);
        })
      );

    return InboxStore.of({
      list: (query) =>
        asViewer("list", (viewer) =>
          Effect.gen(function* () {
            const cursor = inboxCursor(
              cursors,
              viewer,
              query,
              approvals.session(viewer)
            );
            const { asOfSeq, position, approvalBefore }: Resume =
              query.cursor === undefined
                ? { ...(yield* scopeOf(viewer)), ...(yield* cursor.start) }
                : yield* cursor.open(query.cursor);
            const scope = { ...audienceOf(viewer), asOfSeq };
            const shown = yield* shownFor(viewer, scope, approvalBefore);
            const page = groupPage(shown, query.group, query.limit, position);
            return {
              items: yield* withCauseRefs(db, scope, page.items),
              counts: countsOf(shown),
              nextCursor: page.next
                ? cursor.sign({ asOfSeq, position: page.next, approvalBefore })
                : null,
            };
          })
        ),

      counts: asViewer("counts", (viewer) =>
        Effect.gen(function* () {
          const scope = yield* scopeOf(viewer);
          const before = yield* Clock.currentTimeMillis;
          return countsOf(yield* shownFor(viewer, scope, before));
        })
      ),

      get: (ask) =>
        asPerson("get", ask, ({ scope, person }, viewer) =>
          Effect.gen(function* () {
            const { asks, items } = yield* itemsOf(
              scope,
              person,
              { ask },
              true
            );
            const [found] = asks;
            const [item] = items;
            if (found === undefined || item === undefined) {
              const pending = yield* approvals.read(
                viewer,
                yield* Clock.currentTimeMillis
              );
              const approval = pending.find(({ item: row }) => row.ask === ask);
              return approval === undefined
                ? yield* Effect.fail(notFound(ask))
                : { item: approval.item, thread: [], files: [] };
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

      mark: ({ ask, mark, until }) =>
        asPerson("mark", ask, (marker) =>
          writeMark(db, marker, ask, {
            kind: mark,
            ...(until ? { until: DateTime.toDate(until) } : {}),
          }).pipe(Effect.flatMap(marked(ask)))
        ),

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
