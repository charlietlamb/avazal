import { Duration, Effect } from "effect";
import { cascade } from "./cascade";
import { identityCases, judgeIdentities } from "./identity-suggest";
import { LinkJudge } from "./judge";
import type { LinkInput } from "./link-input";
import { type LinkerOptions, runsOf } from "./linker-runs";
import {
  candidateGroups,
  linkerVersionOf,
  refutedKeys,
  rowsOf,
  usageOf,
} from "./linker-steps";
import { decidedActors, orgGraph, type View, workOf } from "./org-graph";
import { LinkPolicy } from "./policy";
import { priorStacker, priorWeights } from "./scorer";
import { embedTexts, semanticTexts } from "./semantic";

export type { LinkerOptions } from "./linker-runs";
export type { LinkRow } from "./rows";

const OVERSIZED_ANCHORS = 6;

export const runLinker = (
  events: Iterable<LinkInput>,
  options: LinkerOptions
) =>
  Effect.gen(function* () {
    const policy = yield* LinkPolicy;
    const judge = yield* LinkJudge;
    const ablate = options.ablate ?? {};
    const view: View = options.prior ?? new Map();
    const weights = options.weights ?? priorWeights;
    const stacker = options.stacker ?? priorStacker;
    const version = linkerVersionOf(
      weights,
      stacker,
      ablate.judge ? undefined : judge.model,
      options.judgeShape
    );
    const runs = runsOf(events, options);
    const graphs = [...runs.values()].map((run) => orgGraph(run, view));
    const [embedTime, vectors] = yield* Effect.timed(
      ablate.inference || ablate.semantic
        ? Effect.succeed([])
        : Effect.forEach(graphs, ({ run }) =>
            embedTexts(semanticTexts(run.state.index))
          )
    );
    const groups = ablate.inference
      ? []
      : graphs
          .flatMap((graph, i) =>
            candidateGroups(
              graph,
              options.groupFilter,
              vectors[i],
              options.judgeShape?.context === "rich"
            )
          )
          .filter(
            (group) => !(ablate.manifest && group.source.kind === "deploy")
          );
    const concurrency = options.concurrency ?? 8;
    const links = yield* cascade(groups, {
      weights,
      stacker,
      policy,
      judge: !ablate.judge,
      groupsPerCall: options.groupsPerCall ?? 1,
      shape: options.judgeShape,
      batchMargin: options.batchMargin ?? 0.3,
      concurrency,
    });
    const decided = decidedActors(view);
    const identity =
      ablate.identity || ablate.judge
        ? { decisions: [], calls: [] }
        : yield* judgeIdentities(
            graphs.flatMap(({ run, trusted }) =>
              identityCases(
                run.orgId,
                run.state,
                trusted,
                (actor) =>
                  run.primaryActors.has(actor) &&
                  !decided.has(`${run.orgId}\n${actor}`)
              )
            ),
            policy.suggestAbove,
            concurrency
          );
    const chosen = links.decisions.filter((decision) => decision.chosen);
    const refuted = refutedKeys(links.decisions);
    const work = graphs.map((graph) => ({
      graph,
      state: workOf(graph, chosen, refuted),
    }));
    const rows = rowsOf({
      chosen,
      graphs,
      identity: identity.decisions,
      version,
      view,
      work,
    });
    const workItems = work.flatMap(({ state }) => state.items);
    const calls = [...links.calls, ...identity.calls];
    return {
      linkerVersion: version,
      rows,
      refuted: new Set([
        ...refuted,
        ...work.flatMap(({ state }) => state.stale),
      ]),
      assertions: rows.map((row) => row.assertion),
      workItems,
      alarms: {
        oversizedWorkItems: workItems.filter(
          (item) => item.anchors >= OVERSIZED_ANCHORS
        ).length,
        refusedMerges: work.reduce((sum, { state }) => sum + state.refused, 0),
        unembedded: links.decisions.filter((d) => d.unembedded).length,
      },
      decisions: links.decisions,
      identity: identity.decisions,
      groups: groups.length,
      embedMs: Duration.toMillis(embedTime),
      calls,
      usage: {
        ...usageOf(calls),
        link: usageOf(links.calls),
        identity: usageOf(identity.calls),
      },
      runs,
    };
  }).pipe(Effect.withSpan("Linker.run"));

export type LinkerResult = Effect.Effect.Success<ReturnType<typeof runLinker>>;
