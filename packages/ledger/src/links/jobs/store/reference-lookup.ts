import { Effect } from "effect";
import type { LedgerReader } from "../../../store/ledger-db";
import { referencedSubjects } from "../../extract/extract-thread";
import { linearWorkspaceEvidence } from "../../extract/linear-workspace";
import { createdOf, type LinkEvent } from "../../extract/link-event";
import { keyspaceOf, type Lookup } from "../../extract/resolve";
import type { Opener } from "../../judge/judge-step";
import type { LinkModel } from "../../model/link-model";
import {
  multipleLinearSources,
  referenceEvents,
  seenScopes,
} from "./thread-events";

const LINEAR_CAP = 100;

export const referenceLookup = (
  db: LedgerReader,
  orgId: string,
  model: LinkModel,
  events: readonly LinkEvent[],
  open: Opener
) =>
  Effect.gen(function* () {
    const subjects = referencedSubjects(model, events);
    const [rows, scopes, multiple] = yield* Effect.all([
      referenceEvents(db, orgId, subjects, LINEAR_CAP + 1),
      seenScopes(db, orgId, [
        ...new Set(subjects.flatMap((subject) => keyspaceOf(subject) ?? [])),
      ]),
      subjects.some((subject) => subject.startsWith("linear:"))
        ? multipleLinearSources(db, orgId)
        : Effect.succeed(false),
    ]);
    const opened = Map.groupBy(
      yield* open(rows),
      ({ subject }): string => subject
    );
    const seen = new Map<string, number>();
    const workspaces = new Map<string, string | null | undefined>();
    for (const [subject, group] of Map.groupBy(
      rows,
      ({ subject }) => subject
    )) {
      const found = opened.get(subject);
      const first = found?.[0];
      if (first !== undefined && first.id === group[0]?.id) {
        seen.set(subject, createdOf(first));
      }
      if (subject.startsWith("linear:")) {
        const complete =
          group.length <= LINEAR_CAP &&
          new Set(group.map(({ source_id }) => source_id)).size === 1 &&
          found?.length === group.length;
        workspaces.set(
          subject,
          complete ? linearWorkspaceEvidence(found) : null
        );
      }
    }
    const known = new Set(scopes.map(({ scope }) => scope));
    return {
      firstSeen: (subject) => seen.get(subject),
      linearWorkspace: (subject) => workspaces.get(subject),
      unscopedLinearKeys: !multiple,
      keyspaceSeen: (subject) => known.has(keyspaceOf(subject) ?? ""),
    } satisfies Lookup;
  });
