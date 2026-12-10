import { shortcodeText } from "@avazal/search/text/emoji";
import type { ActorPerson, PersonRef } from "@/ledger/api/contract/person";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import type { SourceKind } from "@/ledger/api/contract/source";
import {
  accountPerson,
  linkedPerson,
} from "@/ledger/features/log/event-person";
import { webUrl } from "@/ledger/lib/web-url";

export type InboxItem = ServerOutput<"inbox.list">["items"][number];
export type People = ReadonlyMap<string, PersonRef>;

export const isNativeAsk = ({ reason }: Pick<InboxItem, "reason">) =>
  reason === "pr" || reason === "issue";

export type InboxFace =
  | { readonly kind: "person"; readonly person: ActorPerson }
  | { readonly kind: "source"; readonly source: SourceKind }
  | { readonly kind: "unlinked" };

export interface InboxView {
  readonly asker: ActorPerson;
  readonly cause: ActorPerson | undefined;
  readonly face: InboxFace;
  readonly item: InboxItem;
  readonly placeKind: SourceKind;
}

export const personOf = (
  people: People,
  {
    actor,
    person,
    name,
    image,
  }: {
    readonly actor: string;
    readonly person?: string;
    readonly name?: string;
    readonly image?: string;
  },
  data?: Readonly<Record<string, unknown>>
): ActorPerson => {
  const stated = {
    ...data,
    ...(name === undefined ? {} : { actorName: name }),
    ...(image === undefined ? {} : { actorImage: image }),
  };
  return (
    linkedPerson({
      actor,
      data: stated,
      person: person === undefined ? undefined : people.get(person),
    }) ?? accountPerson(actor, stated)
  );
};

export const causeEvent = ({ cause }: InboxItem) =>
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
  if (
    item.action === "openPr" ||
    item.action === "urgentIssue" ||
    item.action === "inProgressIssue"
  ) {
    return {
      kind: "source",
      source: item.action === "openPr" ? "github" : "linear",
    };
  }
  if (event !== undefined && cause === undefined) {
    return { kind: "source", source: event.type.split(".")[0] as SourceKind };
  }
  return { kind: "person", person: cause ?? asker };
};

const causeOf = (
  people: People,
  event: ReturnType<typeof causeEvent>,
  asker: ActorPerson | undefined
) =>
  asker ??
  (event?.person === undefined || event.actor === undefined
    ? undefined
    : personOf(
        people,
        { actor: event.actor, person: event.person },
        event.data
      ));

const placeKindOf = ({ reason, place }: InboxItem): SourceKind => {
  if (reason === "issue") {
    return "linear";
  }
  return place.source === "generic" ? "webhook" : place.source;
};

export const composeInboxItem = (
  item: InboxItem,
  people: People
): InboxView => {
  const event = causeEvent(item);
  const byAsker = event?.actor === item.asker.actor;
  const asker = personOf(people, item.asker, byAsker ? event.data : undefined);
  const cause = causeOf(people, event, byAsker ? asker : undefined);
  return {
    item: {
      ...item,
      openUrl: webUrl(item.openUrl),
      title: shortcodeText(item.title),
    },
    asker,
    cause,
    face: faceOf(item, asker, cause),
    placeKind: placeKindOf(item),
  };
};
