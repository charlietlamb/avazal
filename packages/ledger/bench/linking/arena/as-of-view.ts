import type { LinkInput } from "../../../src/links/link-input";
import { runsOf } from "../../../src/links/linker-runs";
import { orgGraph, workOf } from "../../../src/links/org-graph";
import { threadRootOf } from "../../../src/links/structural";
import type { HardPerson } from "../../fixtures/linking/hard-set";
import { isSlack } from "../paired-context";
import { visibleAt } from "../regression-candidates";
import type { AsOfView, PriorLink, ViewWorkItem } from "./contract";

const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();

const structureOf = (
  events: readonly LinkInput[],
  members: readonly HardPerson[]
) => {
  const visible = new Set(
    events.flatMap((input) => [input.subject, threadRootOf(input)])
  );
  const graphs = [...runsOf(events, { members }).values()].map((run) =>
    orgGraph(run, new Map())
  );
  const links = graphs.flatMap((graph) => {
    const { subjects, threads } = graph.run.state.index;
    const firstOf = (subject: string) =>
      subjects.get(subject)?.first ?? threads.get(subject)?.first ?? 0;
    return graph
      .effective([])
      .edges.filter(
        ({ tier, from, to }) =>
          tier !== "rejected" && visible.has(from) && visible.has(to)
      )
      .map(
        ({ from, to, rel, tier }): PriorLink => ({
          from,
          to,
          rel,
          tier,
          at: iso(Math.max(firstOf(from), firstOf(to))),
        })
      );
  });
  const workItems = graphs.flatMap((graph) =>
    workOf(graph, [], new Set()).items.flatMap(
      ({ anchor, subjects }): ViewWorkItem[] =>
        visible.has(anchor)
          ? [{ anchor, subjects: subjects.filter((s) => visible.has(s)) }]
          : []
    )
  );
  return Object.freeze({
    links: Object.freeze(links),
    workItems: Object.freeze(workItems),
  });
};

export const asOfView = (
  inputs: readonly LinkInput[],
  members: readonly HardPerson[],
  focal: LinkInput
): AsOfView => {
  const events = Object.freeze(
    visibleAt(inputs, focal).map((input) => Object.freeze({ ...input }))
  );
  const seen = new Set(events.map(({ actor }) => actor));
  const orgMembers = Object.freeze(
    members.flatMap((person) => {
      const actorKeys = person.actorKeys.filter((key) => seen.has(key));
      return person.orgId === focal.organizationId && actorKeys.length
        ? [
            {
              ...person,
              actorKeys,
              verifiedEmails: person.verifiedEmails.filter((email) =>
                seen.has(email)
              ),
            },
          ]
        : [];
    })
  );
  let structure: ReturnType<typeof structureOf> | undefined;
  const structured = () => {
    structure ??= structureOf(events, orgMembers);
    return structure;
  };
  return Object.freeze({
    at: focal.occurredAt,
    orgId: focal.organizationId,
    focal: events.find(({ id }) => id === focal.id) ?? focal,
    events,
    members: orgMembers,
    links: () => structured().links,
    workItems: () => structured().workItems,
  });
};

export const slackRows = ({ events }: AsOfView) =>
  events.filter(isSlack).map((input) => ({
    subject: input.subject,
    at: input.occurredAt,
    ts: input.data?.ts,
    threadTs: input.data?.threadTs,
    root: threadRootOf(input),
    channel: input.data?.channelId ?? input.subject.split("/")[1],
    author: input.actor,
    text: input.text ?? "",
  }));

export const activityOf = (
  { events, at }: AsOfView,
  actor: string,
  hours = 72
) =>
  events.filter(
    (input) =>
      input.actor === actor &&
      Date.parse(at) - Date.parse(input.occurredAt) <= hours * HOUR
  );
