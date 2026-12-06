import { Clock, Effect, Logger, LogLevel, Ref } from "effect";
import { ceilingOf } from "./ceiling";
import { predictedSets, type View } from "./clusters";
import { evalEvents, orgIds } from "./corpus-view";
import { falseMerges, suggestionEdges, worstStories } from "./errors";
import {
  deriveWork,
  type EdgeRow,
  edgesOf,
  evalLayer,
  jobStates,
  linkAll,
  type MemberRow,
  membersOf,
} from "./harness";
import { ingest, linkPeople } from "./ingest";
import { type JudgeCall, type JudgeKind, judgeLayer } from "./judges";
import { type Predicted, score } from "./metrics";

export interface EvalConfig {
  readonly judge: JudgeKind;
  readonly name: string;
  readonly people: "linked" | "unlinked";
}

const VIEWS: readonly View[] = ["built", "suggested"];

interface OrgGraph {
  readonly edges: readonly EdgeRow[];
  readonly members: readonly MemberRow[];
  readonly org: string;
}

const edgeCounts = (graphs: readonly OrgGraph[]) =>
  Object.fromEntries(
    [
      ...Map.groupBy(
        graphs.flatMap(({ edges }) => edges),
        (edge) => `${edge.tier} ${edge.rel_class} ${edge.rel}`
      ),
    ]
      .map(([key, group]) => [key, group.length] as const)
      .toSorted(([a], [b]) => a.localeCompare(b))
  );

const membership = (graphs: readonly OrgGraph[]) => {
  const partOf = new Set(
    graphs.flatMap(({ org, members }) =>
      members
        .filter(({ kind }) => kind === "part_of")
        .map(({ subject }) => `${org}|${subject}`)
    )
  );
  const replies = evalEvents.filter(
    (event) => event.doc !== event.event.subject
  );
  const inWork = (event: (typeof evalEvents)[number]) =>
    partOf.has(`${event.org}|${event.event.subject}`);
  return {
    works: new Set(
      graphs.flatMap(({ org, members }) =>
        members.map(({ work_id }) => `${org}|${work_id}`)
      )
    ).size,
    memberKinds: Object.fromEntries(
      [
        ...Map.groupBy(
          graphs.flatMap(({ members }) => members),
          ({ kind }) => kind
        ),
      ].map(([kind, group]) => [kind, group.length])
    ),
    repliesTotal: replies.length,
    repliesThemselvesMembers: replies.filter(inWork).length,
    eventsWhoseSubjectIsMember: Object.fromEntries(
      [...Map.groupBy(evalEvents, (event) => event.event.source)].map(
        ([source, group]) => [
          source,
          `${group.filter(inWork).length}/${group.length}`,
        ]
      )
    ),
  };
};

const viewReport = (graphs: readonly OrgGraph[], view: View) => {
  const predicted: Predicted = new Map(
    graphs.flatMap(({ org, members, edges }) => [
      ...predictedSets(
        evalEvents.filter((event) => event.org === org),
        members,
        edges,
        view
      ),
    ])
  );
  return {
    overall: score(evalEvents, predicted),
    byOrg: Object.fromEntries(
      orgIds.map((org) => [
        org,
        score(
          evalEvents.filter((event) => event.org === org),
          predicted
        ),
      ])
    ),
    worstStories: worstStories(evalEvents, predicted),
    falseMerges: falseMerges(evalEvents, predicted),
  };
};

export const evaluate = (config: EvalConfig) =>
  Effect.gen(function* () {
    const log = yield* Ref.make<JudgeCall[]>([]);
    const started = yield* Clock.currentTimeMillis;
    const run = Effect.gen(function* () {
      for (const org of orgIds) {
        yield* ingest(org);
        if (config.people === "linked") {
          yield* linkPeople(org);
        }
      }
      const linked = yield* linkAll(orgIds);
      for (const org of orgIds) {
        yield* deriveWork(org);
      }
      const jobs = yield* jobStates(orgIds);
      const graphs = yield* Effect.forEach(orgIds, (org) =>
        Effect.map(
          Effect.all([membersOf(org), edgesOf(org)]),
          ([members, edges]) => ({ org, members, edges })
        )
      );
      return { linked, jobs, graphs };
    });
    const { linked, jobs, graphs } = yield* run.pipe(
      Effect.provide(evalLayer(judgeLayer(config.judge, config.people, log))),
      Logger.withMinimumLogLevel(LogLevel.Warning)
    );
    const calls = yield* Ref.get(log);
    const finished = yield* Clock.currentTimeMillis;
    return {
      config,
      seconds: Math.round((finished - started) / 1000),
      rounds: linked.rounds,
      jobs,
      edges: edgeCounts(graphs),
      membership: membership(graphs),
      views: Object.fromEntries(
        VIEWS.map((view) => [view, viewReport(graphs, view)])
      ),
      suggestions: orgIds.map((org) =>
        suggestionEdges(
          org,
          graphs.find((graph) => graph.org === org)?.edges ?? []
        )
      ),
      judge: config.judge === "none" ? undefined : ceilingOf(calls),
      calls,
    };
  });

export type ConfigReport = Effect.Effect.Success<ReturnType<typeof evaluate>>;
