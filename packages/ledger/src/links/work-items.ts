import { createHash } from "node:crypto";
import type { Clusters } from "./clusters";
import { isAnchor, subjectKind } from "./subject-kind";

export interface WorkItem {
  readonly anchor: string;
  readonly id: string;
  readonly orgId: string;
  readonly subjects: readonly string[];
}

export const workId = (orgId: string, anchor: string) =>
  `wrk_${createHash("sha256").update(`${orgId}\n${anchor}`).digest("hex").slice(0, 20)}`;

export const workItemsOf = (
  orgId: string,
  clusters: Clusters,
  firstSeen: (subject: string) => number
): WorkItem[] =>
  [...clusters.groups().values()].flatMap((subjects) => {
    const anchor = subjects
      .filter((subject) => isAnchor(subjectKind(subject)))
      .sort((a, b) => firstSeen(a) - firstSeen(b) || a.localeCompare(b))[0];
    return anchor
      ? [
          {
            id: workId(orgId, anchor),
            orgId,
            anchor,
            subjects: subjects.sort(),
          },
        ]
      : [];
  });
