import { DateTime, Effect, Option, Redacted, Schema } from "effect";
import { DOOR_PATH } from "../../intake/door-route";
import { IntakeStore } from "../../intake/store/intake-store";
import type { LastEvent } from "../../intake/store/last-events";
import type { SourceRecord } from "../../intake/store/source-record";
import { type OrganizationId, SourceId } from "../../schema/ids";
import { personOf } from "../../schema/person-of";
import type { Member } from "../../schema/settings";
import { SourceKind } from "../../sources/source-kind";
import { Directory } from "../directory";
import { PublicOrigin } from "./public-origin";
import { fieldsOf } from "./webhook-fields";

const SECRET_HINT_LENGTH = 4;

const decodeKind = Schema.decodeUnknownSync(SourceKind);

const statusOf = (source: SourceRecord) => {
  if (!source.enabled) {
    return "disconnected" as const;
  }
  return source.received ? ("live" as const) : ("waiting" as const);
};

const ownerOf = (members: ReadonlyMap<string, Member>, createdBy: string) => {
  const member = members.get(personOf(createdBy));
  return member === undefined
    ? { id: `per_${createdBy}` as const, name: createdBy }
    : {
        id: member.personId as `per_${string}`,
        name: member.name,
        ...(member.image === undefined ? {} : { image: member.image }),
      };
};

const lastEventOf = (last: LastEvent | undefined) =>
  last === undefined
    ? {}
    : {
        lastEvent: {
          at: DateTime.unsafeMake(last.atMicros / 1000),
          title: last.title,
        },
      };

const viewOf =
  (
    origin: string,
    members: ReadonlyMap<string, Member>,
    lastEvents: ReadonlyMap<string, LastEvent>
  ) =>
  (source: SourceRecord) => ({
    id: SourceId.make(source.id),
    kind: decodeKind(source.kind),
    name: source.name,
    status: statusOf(source),
    owner: ownerOf(members, source.createdBy),
    visibility: "workspace" as const,
    createdAt: DateTime.unsafeMake(source.createdMicros / 1000),
    webhook: {
      url: `${origin}${DOOR_PATH.replace(":sourceId", source.id)}`,
      secretHint: Option.fromNullable(source.secrets[0]).pipe(
        Option.map(({ value }) =>
          Redacted.value(value).slice(-SECRET_HINT_LENGTH)
        ),
        Option.getOrElse(() => "")
      ),
      fields: fieldsOf(source.mapping),
    },
    enabled: source.enabled,
    mapping: source.mapping,
    ...lastEventOf(lastEvents.get(source.id)),
  });

export const makeSourceViews = Effect.gen(function* () {
  const store = yield* IntakeStore;
  const directory = yield* Directory;
  const origin = yield* PublicOrigin;
  return (orgId: OrganizationId, sources: readonly SourceRecord[]) =>
    Effect.gen(function* () {
      const { items } = yield* directory.members(orgId);
      const lastEvents = yield* store.lastEvents(
        orgId,
        sources
          .filter((source) => statusOf(source) === "live")
          .map(({ id }) => id)
      );
      const members = new Map(items.map((member) => [member.personId, member]));
      return sources.map(viewOf(origin, members, lastEvents));
    }).pipe(Effect.withSpan("SourceViews.of"));
});
