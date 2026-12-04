import type { Source, TargetKind } from "./blocking";
import { type Group, groupFor, pullSource } from "./candidate-group";
import type { Clusters } from "./clusters";
import { manifestGroups } from "./manifest";
import type { OrgIndex } from "./org-index";
import type { ScoreRequest } from "./proposal";
import type { Vectors } from "./semantic";
import { isAnchor, type SubjectKind, subjectKind } from "./subject-kind";

export type { Candidate, TargetKind } from "./blocking";
export type { Group } from "./candidate-group";

const missing = (
  kinds: ReadonlySet<SubjectKind> | undefined,
  kind: TargetKind
) => !kinds?.has(kind);

const mentionsSeveral = (
  clusters: Clusters,
  index: OrgIndex,
  requests: readonly ScoreRequest[]
) => {
  const roots = new Set<string>();
  for (const request of requests) {
    const { mention } = request;
    if (
      mention &&
      mention.kind !== "pr-number" &&
      !mention.hedged &&
      mention.ambiguity === 1 &&
      isAnchor(index.subjects.get(request.target)?.kind ?? "other")
    ) {
      roots.add(clusters.find(request.target));
    }
  }
  return roots.size >= 2;
};

export const groupsFor = (
  orgId: string,
  index: OrgIndex,
  clusters: Clusters,
  requests: ReadonlyMap<string, readonly ScoreRequest[]>,
  vectors?: Vectors
): Group[] => {
  const kinds = clusters.kinds();
  const kindsOf = (subject: string) =>
    kinds.get(clusters.find(subject)) ?? new Set([subjectKind(subject)]);
  const groups: Group[] = [];
  const push = (group: Group | undefined) => {
    if (group) {
      groups.push(group);
    }
  };
  for (const thread of index.threads.values()) {
    const has = kindsOf(thread.root);
    const asked = requests.get(thread.root) ?? [];
    const multi = mentionsSeveral(clusters, index, asked);
    const source: Source = {
      subject: thread.root,
      kind: "thread",
      text: thread.text,
      terms: thread.terms,
      people: thread.people,
      author: thread.author,
      first: thread.first,
      last: thread.last,
    };
    for (const kind of ["pr", "ticket"] as const) {
      if (multi || missing(has, kind)) {
        push(groupFor(orgId, index, source, kind, asked, multi, vectors));
      }
    }
  }
  for (const info of index.subjects.values()) {
    if (info.kind === "deploy") {
      for (const kind of ["pr", "ticket"] as const) {
        groups.push(
          ...manifestGroups(
            orgId,
            index,
            info,
            kind,
            requests.get(info.subject) ?? [],
            vectors
          )
        );
      }
      continue;
    }
    if (info.kind !== "pr" || !missing(kindsOf(info.subject), "ticket")) {
      continue;
    }
    const asked = requests.get(info.subject) ?? [];
    push(
      groupFor(
        orgId,
        index,
        pullSource(info),
        "ticket",
        asked,
        mentionsSeveral(clusters, index, asked),
        vectors
      )
    );
  }
  return groups;
};
