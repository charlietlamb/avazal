import { Either, Encoding, Schema } from "effect";
import { SubjectKey } from "./envelope";
import { AskId, EventId, PersonId, SourceId, WorkId } from "./ids";
import { LinkKey } from "./link";

const reference = <const K extends string, A, I>(
  kind: K,
  id: Schema.Schema<A, I>
) => Schema.Struct({ kind: Schema.Literal(kind), id });

export const EventRef = reference("event", EventId);
export const SubjectRef = reference(
  "subject",
  SubjectKey.pipe(
    Schema.filter((id) => id.isWellFormed() && !id.includes("\0"))
  )
);
export const WorkRef = reference("work", WorkId);
export const LinkEntityRef = reference("link", LinkKey);
export const PersonRef = reference("person", PersonId);
export const SourceEntityRef = reference("source", SourceId);
export const AskRef = reference("ask", AskId);

export const EntityRef = Schema.Union(
  EventRef,
  SubjectRef,
  WorkRef,
  LinkEntityRef,
  PersonRef,
  SourceEntityRef,
  AskRef
);
export type EntityRef = typeof EntityRef.Type;

const scheme = "avazal-ledger://organizations";
const entityPath = (org: string) =>
  `${scheme}/${encodeURIComponent(org)}/entities/`;
export const entityUriTemplate = `${scheme}/{org}/entities/{kind}/{id}`;

export const entityUri = (org: string, ref: EntityRef) =>
  `${entityPath(org)}${ref.kind}/${encodeURIComponent(ref.id)}`;

const decodeRef = Schema.decodeUnknownEither(EntityRef);

export const parseEntityUri = (
  uri: string,
  org: string
): EntityRef | undefined => {
  const prefix = entityPath(org);
  if (!uri.startsWith(prefix)) {
    return;
  }
  const [kind, segment, extra] = uri.slice(prefix.length).split("/");
  if (segment === undefined || extra !== undefined) {
    return;
  }
  const ref = Either.flatMap(Encoding.decodeUriComponent(segment), (id) =>
    decodeRef({ kind, id })
  );
  return Either.isRight(ref) && entityUri(org, ref.right) === uri
    ? ref.right
    : undefined;
};
