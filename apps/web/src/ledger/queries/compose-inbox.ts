import type { EventView } from "@/ledger/api/contract/event";
import type { PersonRef } from "@/ledger/api/contract/person";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import type { SourceKind } from "@/ledger/api/contract/source";
import type { ActorPerson } from "@/ledger/features/log/event-person";
import { toEventView } from "@/ledger/queries/to-event-view";

export type InboxItem = ServerOutput<"inbox.list">["items"][number];
type Detail = ServerOutput<"inbox.get">;
type Work = ServerOutput<"work.get">;
type People = ReadonlyMap<string, PersonRef>;

export type InboxFace =
  | { readonly kind: "person"; readonly person: ActorPerson }
  | { readonly kind: "source"; readonly source: SourceKind }
  | { readonly kind: "unlinked" };

export interface InboxView {
  readonly asker: ActorPerson;
  readonly cause: ActorPerson | undefined;
  readonly face: InboxFace;
  readonly item: InboxItem;
}

export interface InboxDetailView extends InboxView {
  readonly askId: string | undefined;
  readonly checks: ReadonlyMap<string, string>;
  readonly events: readonly EventView[];
  readonly files: Detail["files"];
  readonly linked: readonly EventView[];
  readonly thread: readonly EventView[];
}

const CHECKS = "github.check_suite.completed";

const nameOf = (actor: string) => actor.split(":").at(-1) ?? actor;

const personOf = (
  people: People,
  { actor, person }: { readonly actor: string; readonly person?: string }
): ActorPerson =>
  (person === undefined ? undefined : people.get(person)) ?? {
    id: actor,
    name: nameOf(actor),
  };

const causeEvent = ({ cause }: InboxItem) =>
  cause !== undefined && "event" in cause ? cause.event : undefined;

const faceOf = (
  item: InboxItem,
  asker: ActorPerson,
  cause: ActorPerson | undefined
): InboxFace => {
  if (item.cause?._tag === "unlinked") {
    return { kind: "unlinked" };
  }
  const event = causeEvent(item);
  if (event !== undefined && cause === undefined) {
    return { kind: "source", source: event.type.split(".")[0] as SourceKind };
  }
  return { kind: "person", person: cause ?? asker };
};

export const composeInboxItem = (
  item: InboxItem,
  people: People
): InboxView => {
  const event = causeEvent(item);
  const asker = personOf(people, item.asker);
  const cause =
    event?.person === undefined || event.actor === undefined
      ? undefined
      : personOf(people, { actor: event.actor, person: event.person });
  return { item, asker, cause, face: faceOf(item, asker, cause) };
};

const byTime = (a: EventView, b: EventView) =>
  a.occurredAt.localeCompare(b.occurredAt) || a.seq - b.seq;

const checksOf = (events: readonly EventView[]) =>
  new Map(
    events
      .filter((event) => event.type === CHECKS)
      .map((event) => [event.subject, String(event.data?.conclusion)])
  );

export const composeInboxDetail = (
  detail: Detail,
  work: Work | undefined,
  people: People
): InboxDetailView => {
  const view = (wire: Detail["thread"]) =>
    wire.map((event) => toEventView(event, people)).sort(byTime);
  const all = view([
    ...new Map(
      [...detail.thread, ...(work?.events ?? [])].map((event) => [
        event.id,
        event,
      ])
    ).values(),
  ]);
  const shown = all.filter((event) => event.type !== CHECKS);
  const inThread = new Set(detail.thread.map(({ id }) => id));
  const asked =
    detail.item.cause?._tag === "asked" ? causeEvent(detail.item) : undefined;
  return {
    ...composeInboxItem(detail.item, people),
    askId: asked?.id,
    checks: checksOf(all),
    events: shown,
    files: detail.files,
    linked: shown.filter(({ id }) => !inThread.has(id)),
    thread: shown.filter(({ id }) => inThread.has(id)),
  };
};
