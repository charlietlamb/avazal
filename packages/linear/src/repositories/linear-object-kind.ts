import {
  isLinearIdentifier,
  type LinearIdentifier,
  type LinearIssue,
} from "@avazal/schema/linear/linear";
import type { ObjectId } from "@avazal/schema/refs/object-id";
import {
  type KindRef,
  objectKind,
  summariesByRef,
} from "@avazal/schema/refs/object-kinds";
import type { RefKey } from "@avazal/schema/refs/object-ref";
import type {
  ObjectSummary,
  SummaryOf,
} from "@avazal/schema/refs/object-summary";
import { Array as Arr, Effect, Option } from "effect";
import { ISSUES_PER_PAGE } from "../graphql/operations";
import { LinearProvider } from "../linear-provider";
import { type LinearAccess, LinearConnections } from "./linear-connections";

const PREFIX = "lin_";
const NONE: ReadonlyMap<RefKey, ObjectSummary> = new Map();

const summaryOf = (issue: LinearIssue): SummaryOf<"LinearIssue"> => ({
  _tag: "LinearIssue",
  id: `${PREFIX}${issue.identifier}`,
  url: issue.url,
  title: issue.title,
  identifier: issue.identifier,
  state: issue.state,
  priority: issue.priority,
  assignee: issue.assignee?.name ?? null,
});

const identifierOf = (
  ref: KindRef<"LinearIssue">,
  { workspace }: LinearAccess
): LinearIdentifier | null => {
  const identifier =
    ref._tag === "Avazal"
      ? ref.id.slice(PREFIX.length)
      : ref.workspace === workspace.urlKey && ref.identifier;
  return identifier && isLinearIdentifier(identifier) ? identifier : null;
};

export const makeLinearObjectKind = Effect.gen(function* () {
  const connections = yield* LinearConnections;
  const provider = yield* LinearProvider;

  const resolveWith = (
    access: LinearAccess,
    refs: readonly KindRef<"LinearIssue">[]
  ) => {
    const keys = Arr.dedupe(
      refs.flatMap((ref) => identifierOf(ref, access) ?? [])
    );
    return Effect.forEach(
      Arr.chunksOf(keys, ISSUES_PER_PAGE),
      (chunk) => provider.issues(access.token, { _tag: "Keys", keys: chunk }),
      { concurrency: 2 }
    ).pipe(
      Effect.map((pages) => {
        const found = new Map(
          pages.flatMap(({ issues }) =>
            issues.map((issue) => [issue.identifier, summaryOf(issue)] as const)
          )
        );
        return summariesByRef(refs, (ref) => {
          const identifier = identifierOf(ref, access);
          return identifier === null ? undefined : found.get(identifier);
        });
      })
    );
  };

  return objectKind({
    prefix: "lin",
    tags: ["LinearIssue"],
    search: (_viewer, text) => {
      const identifier = text.trim().toUpperCase();
      return Effect.succeed(
        isLinearIdentifier(identifier)
          ? [`${PREFIX}${identifier}` satisfies ObjectId]
          : []
      );
    },
    resolve: (viewer, refs) =>
      connections.access(viewer.organizationId).pipe(
        Effect.flatMap(
          Option.match({
            onNone: () => Effect.succeed(NONE),
            onSome: (access) => resolveWith(access, refs),
          })
        ),
        Effect.catchAll((error) =>
          Effect.logWarning("Linear refs unresolved").pipe(
            Effect.annotateLogs({ reason: error._tag }),
            Effect.as(NONE)
          )
        ),
        Effect.withSpan("LinearObjectKind.resolve", {
          attributes: { refs: refs.length },
        })
      ),
  });
});
