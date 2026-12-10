import type { EventView } from "@/ledger/api/contract/event";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import type { SourceKind } from "@/ledger/api/contract/source";
import { anchorKind } from "@/ledger/features/chains/chain-anchor";
import { CHECKS, isCheck } from "@/ledger/features/timeline/check-outcome";
import { webUrl } from "@/ledger/lib/web-url";
import { isSourceKind } from "@/ledger/queries/compose-chain";
import {
  causeEvent,
  composeInboxItem,
  type InboxView,
  isNativeAsk,
  type People,
} from "@/ledger/queries/compose-inbox";
import { toEventView } from "@/ledger/queries/to-event-view";

type Detail = ServerOutput<"inbox.get">;
type Work = ServerOutput<"work.get">;

export interface InboxChip {
  readonly kind: SourceKind | undefined;
  readonly label: string;
}

export interface InboxDetailView extends InboxView {
  readonly askId: string | undefined;
  readonly checks: ReadonlyMap<string, string>;
  readonly chips: readonly InboxChip[];
  readonly eventCount: number;
  readonly events: readonly EventView[];
  readonly files: Detail["files"];
  readonly linked: readonly EventView[];
  readonly subject: string | undefined;
  readonly thread: readonly EventView[];
}

const OPENED = "github.pull_request.opened";

const byTime = (a: EventView, b: EventView) =>
  a.occurredAt.localeCompare(b.occurredAt) || a.seq - b.seq;

const checksOf = (events: readonly EventView[]) =>
  new Map(
    events
      .filter((event) => event.type === CHECKS)
      .map((event) => [event.subject, String(event.data?.conclusion)])
  );

const chipsOf = (
  work: Work | undefined,
  events: readonly EventView[]
): InboxChip[] =>
  work === undefined
    ? []
    : [
        {
          kind: anchorKind(
            work.key,
            events
              .map(({ type }) => type.split(".")[0] ?? "")
              .filter(isSourceKind)
          ),
          label: work.key,
        },
        ...events
          .filter((event) => event.type === OPENED)
          .map((event) => ({
            kind: "github" as const,
            label: `#${String(event.data?.number)}`,
          })),
      ];

export const composeInboxDetail = (
  detail: Detail,
  work: Work | undefined,
  people: People
): InboxDetailView => {
  const all = [
    ...new Map(
      [...detail.thread, ...(work?.events ?? [])].map((event) => [
        event.id,
        event,
      ])
    ).values(),
  ]
    .map((event) => toEventView(event, people))
    .sort(byTime);
  const shown = all.filter((event) => !isCheck(event));
  const inThread = new Set(detail.thread.map(({ id }) => id));
  const event = causeEvent(detail.item);
  return {
    ...composeInboxItem(detail.item, people),
    askId:
      detail.item.cause?._tag === "asked" &&
      !detail.item.own &&
      !isNativeAsk(detail.item)
        ? event?.id
        : undefined,
    checks: checksOf(all),
    chips: chipsOf(work, shown),
    eventCount: all.length,
    events: shown,
    files: detail.files.flatMap((file) => {
      const link = webUrl(file.link);
      return link === undefined ? [] : [{ ...file, link }];
    }),
    linked: shown.filter(({ id }) => !inThread.has(id)),
    subject: event?.subject ?? detail.thread[0]?.subject,
    thread: shown.filter(({ id }) => inThread.has(id)),
  };
};
