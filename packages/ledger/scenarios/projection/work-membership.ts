import {
  isTrustedLink,
  type LinkRecord,
  type ProjectedEvent,
  projectionKey,
} from "./projection-schema";
import { workAnchor, workLifecycle } from "./work-lifecycle";

export const resolveLinks = (
  events: readonly ProjectedEvent[],
  links: readonly LinkRecord[]
) => {
  const subjects = new Map(events.map(({ id, subject }) => [id, subject]));
  const resolve = (ref: string) => subjects.get(ref) ?? ref;
  return links.map((link) => ({
    ...link,
    fromSubject: resolve(link.from),
    toSubject: resolve(link.to),
  }));
};

const deployType = /(^|\.)(deploy|deployment)(\.|$)/u;
const sharedRelations = new Set(["shared", "touches"]);

const addNeighbor = (
  adjacency: Map<string, Set<string>>,
  from: string,
  to: string
) => {
  const neighbors = adjacency.get(from);
  if (neighbors) {
    neighbors.add(to);
  } else {
    adjacency.set(from, new Set([to]));
  }
};

export const workMembership = (
  events: readonly ProjectedEvent[],
  links: ReturnType<typeof resolveLinks>
) => {
  const subjects = new Map<string, ProjectedEvent[]>();
  const sharedSubjects = new Set<string>();
  for (const event of events) {
    const list = subjects.get(event.subject);
    if (list) {
      list.push(event);
    } else {
      subjects.set(event.subject, [event]);
    }
    if (deployType.test(event.type)) {
      sharedSubjects.add(event.subject);
    }
  }
  const anchors = [...subjects.values()]
    .flatMap((group) => workAnchor(group) ?? [])
    .sort(
      (a, b) => a.firstSeq - b.firstSeq || a.subject.localeCompare(b.subject)
    );
  const bySubject = new Map(anchors.map((anchor) => [anchor.subject, anchor]));
  const adjacency = new Map<string, Set<string>>();
  const touches = new Map<string, Set<string>>();
  for (const link of links) {
    const { fromSubject: from, toSubject: to, rel } = link;
    if (
      !isTrustedLink(link) ||
      rel === "mentions" ||
      from === to ||
      !(subjects.has(from) && subjects.has(to))
    ) {
      continue;
    }
    const graph =
      sharedRelations.has(rel) ||
      sharedSubjects.has(from) ||
      sharedSubjects.has(to)
        ? touches
        : adjacency;
    addNeighbor(graph, from, to);
    addNeighbor(graph, to, from);
  }

  const visited = new Set<string>();
  return anchors.flatMap((anchor) => {
    if (visited.has(anchor.subject)) {
      return [];
    }
    const members = [anchor.subject];
    visited.add(anchor.subject);
    const membership = new Set(members);
    const sharedTouches = new Set<string>();
    for (const subject of members) {
      for (const other of adjacency.get(subject) ?? []) {
        if (!visited.has(other)) {
          visited.add(other);
          membership.add(other);
          members.push(other);
        }
      }
      for (const other of touches.get(subject) ?? []) {
        sharedTouches.add(other);
      }
    }
    return {
      id: `wrk_${projectionKey(anchor.subject).slice(0, 32)}`,
      anchor: anchor.subject,
      members: members.sort(),
      sharedTouches: [...sharedTouches]
        .filter((subject) => !membership.has(subject))
        .sort(),
      lifecycle: workLifecycle(
        anchor,
        members.flatMap((subject) => bySubject.get(subject) ?? [])
      ),
    };
  });
};
