import { DateTime, Effect, Option, Redacted } from "effect";
import { DOOR_PATH } from "../../intake/door-route";
import { IntakeStore } from "../../intake/store/intake-store";
import type { LastEvent } from "../../intake/store/last-events";
import type { SourceRecord } from "../../intake/store/source-record";
import type { StoreUnavailable } from "../../schema/errors";
import { SourceId } from "../../schema/ids";
import { personOf } from "../../schema/person-of";
import type { Member } from "../../schema/settings";
import { Directory } from "../directory";
import { PublicOrigin } from "./public-origin";
import {
  type ConnectedDetail,
  connectedKind,
  SourceConnectors,
  type Viewer,
} from "./source-connectors";
import type { SourceView } from "./sources-schema";
import { fieldsOf } from "./webhook-fields";
import { sourceStatus } from "./wire-kinds";

const SECRET_HINT_LENGTH = 4;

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

const endpointOf = (origin: string, source: SourceRecord) => ({
  url: `${origin}${DOOR_PATH.replace(":sourceId", source.id)}`,
  secretHint: Option.fromNullable(source.secrets[0]).pipe(
    Option.map(({ value }) => Redacted.value(value).slice(-SECRET_HINT_LENGTH)),
    Option.getOrElse(() => "")
  ),
});

type Details = ReadonlyMap<string, ConnectedDetail<unknown>>;

const kindOf = (
  origin: string,
  source: SourceRecord,
  details: Details
): Option.Option<Pick<SourceView, "kind"> & Record<string, unknown>> => {
  if (source.kind === "generic") {
    return Option.some({
      kind: "webhook",
      webhook: {
        ...endpointOf(origin, source),
        fields: fieldsOf(source.mapping),
        ...(source.sender === undefined ? {} : { sender: source.sender }),
      },
    });
  }
  if (source.kind === "github") {
    return Option.some({
      kind: "github",
      github: { via: "webhook", ...endpointOf(origin, source) },
    });
  }
  return Option.flatMap(connectedKind(source.kind), (kind) =>
    Option.map(Option.fromNullable(details.get(source.id)), (found) => ({
      kind,
      [kind]: found.detail,
      ...(found.status === undefined ? {} : { status: found.status }),
    }))
  );
};

export const makeSourceViews = Effect.gen(function* () {
  const store = yield* IntakeStore;
  const directory = yield* Directory;
  const origin = yield* PublicOrigin;
  const connectors = yield* SourceConnectors;
  const detailsOf = (viewer: Viewer, sources: readonly SourceRecord[]) =>
    Effect.map(
      Effect.forEach(
        [
          ...new Set(
            sources.flatMap((source) =>
              Option.toArray(connectedKind(source.kind))
            )
          ),
        ],
        (kind): Effect.Effect<Details, StoreUnavailable> =>
          connectors[kind].details(viewer)
      ),
      (maps): Details => new Map(maps.flatMap((map) => [...map]))
    );
  return (viewer: Viewer, sources: readonly SourceRecord[]) =>
    Effect.gen(function* () {
      const { orgId } = viewer;
      const [{ items }, details, lastEvents] = yield* Effect.all([
        directory.members(orgId),
        detailsOf(viewer, sources),
        store.lastEvents(
          orgId,
          sources.map(({ id }) => id)
        ),
      ]);
      const members = new Map(items.map((member) => [member.personId, member]));
      return sources.flatMap((source) =>
        Option.toArray(
          Option.map(
            kindOf(origin, source, details),
            (kind) =>
              ({
                id: SourceId.make(source.id),
                name: source.name,
                status: sourceStatus(source),
                owner: ownerOf(members, source.createdBy),
                visibility:
                  source.privateTo === undefined ? "workspace" : "private",
                createdAt: DateTime.unsafeMake(source.createdMicros / 1000),
                enabled: source.enabled,
                mapping: source.mapping,
                ...lastEventOf(lastEvents.get(source.id)),
                ...kind,
              }) as SourceView
          )
        )
      );
    }).pipe(Effect.withSpan("SourceViews.of"));
});
