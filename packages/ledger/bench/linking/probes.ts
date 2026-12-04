import { Effect, Either, Schema } from "effect";
import { LinkAssertion, linkKey } from "../../src/links/link";
import type { LinkInput } from "../../src/links/link-input";
import type { LinkerResult } from "../../src/links/linker";
import { clusterRels } from "../../src/links/policy";
import { currentView, type LogRow, live, revise } from "../../src/links/revise";
import { isAnchor, subjectKind } from "../../src/links/subject-kind";
import type { HardRunOptions, HardWorld } from "./run-hard";
import { runOn } from "./run-hard";

const decode = Schema.decodeUnknownEither(LinkAssertion);

export const undecodable = (result: LinkerResult) =>
  result.rows.filter((row) => Either.isLeft(decode(row.assertion))).length;

export const unclustered = (result: LinkerResult) => {
  const covered = new Set(result.workItems.flatMap((item) => item.subjects));
  const anchors = [...result.runs.values()].flatMap((run) =>
    [...run.state.index.subjects.keys()].filter((subject) =>
      isAnchor(subjectKind(subject))
    )
  );
  return {
    anchors: anchors.length,
    missing: anchors.filter((subject) => !covered.has(subject)).length,
  };
};

const strong = new Set(["verified", "asserted", "extracted", "confirmed"]);

export const decoyLeaks = (world: HardWorld, result: LinkerResult) => {
  const subjects = new Map(
    world.inputs.map((input) => [input.id, input.subject])
  );
  const decoyOf = new Map<string, string>();
  for (const item of world.set.workItems) {
    if (item.decoy) {
      for (const subject of item.subjects) {
        decoyOf.set(subject, item.decoyKind ?? "decoy");
      }
    }
  }
  const leaks: Record<string, { trusted: number; suggested: number }> = {};
  for (const { assertion } of result.rows) {
    if (!clusterRels.has(assertion.rel)) {
      continue;
    }
    const from = subjects.get(assertion.from) ?? assertion.from;
    const to = subjects.get(assertion.to) ?? assertion.to;
    const kind = decoyOf.get(from) ?? decoyOf.get(to);
    if (kind && !world.truth.sameItem(from, to)) {
      const entry = leaks[kind] ?? { trusted: 0, suggested: 0 };
      entry[strong.has(assertion.tier) ? "trusted" : "suggested"] += 1;
      leaks[kind] = entry;
    }
  }
  return leaks;
};

export const largeMargins = (result: LinkerResult, margin = 0.8) => {
  const bySource = new Map<string, number[]>();
  for (const d of result.decisions) {
    if (d.stage === "judged") {
      const key = `${d.source}|${d.kind}`;
      bySource.set(key, [...(bySource.get(key) ?? []), d.feature]);
    }
  }
  return [...bySource.values()].filter((features) => {
    const [top = 0, second = 0] = features.sort((a, b) => b - a);
    return top - second >= margin;
  }).length;
};

const membership = (log: readonly LogRow[]) => {
  const out = new Map<string, string>();
  for (const row of live(currentView(log))) {
    if (row.assertion.rel === "part_of") {
      out.set(row.assertion.from, row.assertion.to);
    }
  }
  return out;
};

export const appendRun = (log: LogRow[], result: LinkerResult) => {
  const changes = revise(
    currentView(log),
    result.assertions,
    result.refuted,
    result.linkerVersion
  );
  let seq = log.at(-1)?.seq ?? 0;
  for (const assertion of changes) {
    seq += 1;
    log.push({ seq, key: linkKey(assertion), assertion });
  }
  return changes;
};

export const paged = (
  world: HardWorld,
  pageSize: number,
  options: HardRunOptions = {}
) =>
  Effect.gen(function* () {
    const log: LogRow[] = [];
    let identityCalls = 0;
    let linkCalls = 0;
    let multiplyAsserted = 0;
    for (let start = 0; start < world.inputs.length; start += pageSize) {
      const page = world.inputs.slice(start, start + pageSize);
      const context: LinkInput[] = world.inputs.slice(0, start);
      const prior = currentView(log);
      const { result } = yield* runOn(
        { ...world, inputs: page },
        { ...options, linker: { ...options.linker, context, prior } }
      );
      identityCalls +=
        result.usage.identity.calls - result.usage.identity.cached;
      linkCalls += result.usage.link.calls - result.usage.link.cached;
      appendRun(log, result);
    }
    const owners = new Map<string, Set<string>>();
    for (const row of live(currentView(log))) {
      if (row.assertion.rel === "part_of") {
        const set = owners.get(row.assertion.from) ?? new Set<string>();
        set.add(row.assertion.to);
        owners.set(row.assertion.from, set);
        multiplyAsserted += set.size > 1 ? 1 : 0;
      }
    }
    return {
      log,
      membership: membership(log),
      identityCalls,
      linkCalls,
      multiplyAsserted,
    };
  });

export const idDrift = (
  full: ReadonlyMap<string, string>,
  pagedMembership: ReadonlyMap<string, string>
) => {
  let differ = 0;
  for (const [subject, id] of full) {
    differ += pagedMembership.get(subject) === id ? 0 : 1;
  }
  return { subjects: full.size, differ };
};

export const inferredLive = (log: readonly LogRow[]) =>
  live(currentView(log)).filter((row) => row.assertion.tier === "inferred")
    .length;

export const fullMembership = (result: LinkerResult) => {
  const log: LogRow[] = [];
  appendRun(log, result);
  return membership(log);
};
