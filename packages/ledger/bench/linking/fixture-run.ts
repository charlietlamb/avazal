import { Effect, Layer } from "effect";
import { FakeJudgeLive } from "../../src/links/fake-judge";
import { runLinker } from "../../src/links/linker";
import { LinkPolicyDefault } from "../../src/links/policy";
import { makeFixtures } from "../fixtures";
import { toLinkInputs } from "./link-inputs";
import { fullMembership } from "./probes";
import { ratio, wilson } from "./tally";

const count = Number(process.argv[2] ?? 100_000);
const keepRefs = process.argv.includes("--refs");
const fixtures = makeFixtures(count);
const { inputs, byKey } = toLinkInputs(fixtures.events, { keepRefs });
const typeOf = new Map(inputs.map((input) => [input.subject, input.type]));
const missed: Record<string, number> = {};
const members = fixtures.people.map((person) => ({
  ...person,
  verifiedEmails: [],
}));
const heapBefore = process.memoryUsage().heapUsed;
const started = performance.now();
const result = await Effect.runPromise(
  runLinker(inputs, { members, useEnvelopeRefs: keepRefs }).pipe(
    Effect.provide(Layer.merge(LinkPolicyDefault, FakeJudgeLive))
  )
);
const ms = performance.now() - started;
const heapMb = (process.memoryUsage().heapUsed - heapBefore) / 1_048_576;

const owner = fullMembership(result);
const itemMembers = new Map<string, Set<string>>();
for (const [subject, item] of owner) {
  const set = itemMembers.get(item) ?? new Set<string>();
  set.add(subject);
  itemMembers.set(item, set);
}

let tp = 0;
let fp = 0;
let fn = 0;
let deploysInItem = 0;
for (const chain of fixtures.chains) {
  const related = new Set(
    chain.events.flatMap((key) => byKey.get(key.idempotencyKey)?.subject ?? [])
  );
  related.delete(chain.deploySubject);
  const item = owner.get(chain.prSubject);
  const got = item === undefined ? new Set<string>() : itemMembers.get(item);
  for (const subject of got ?? []) {
    if (subject === chain.deploySubject) {
      deploysInItem += 1;
    } else if (related.has(subject)) {
      tp += 1;
    } else {
      fp += 1;
    }
  }
  for (const subject of related) {
    if (!got?.has(subject)) {
      fn += 1;
      const type = typeOf.get(subject) ?? "unknown";
      missed[type] = (missed[type] ?? 0) + 1;
    }
  }
}

const stages: Record<string, number> = {};
for (const decision of result.decisions) {
  stages[decision.stage] = (stages[decision.stage] ?? 0) + 1;
}
const perThousand = (n: number) => ratio(n * 1000, inputs.length);

process.stdout.write(
  `${JSON.stringify(
    {
      events: inputs.length,
      keepRefs,
      chains: fixtures.chains.length,
      rows: result.rows.length,
      rowsPerEvent: ratio(result.rows.length, inputs.length),
      linkerMs: Math.round(ms),
      usPerEvent: ratio(ms * 1000, inputs.length),
      heapMb: Math.round(heapMb),
      callsPerThousandEvents: {
        link: perThousand(result.usage.link.calls),
        identity: perThousand(result.usage.identity.calls),
      },
      decisionStages: stages,
      workItemNodes: {
        tp,
        fp,
        fn,
        precision: ratio(tp, tp + fp),
        precisionCi95: wilson(tp, tp + fp),
        recall: ratio(tp, tp + fn),
        recallCi95: wilson(tp, tp + fn),
        deploysInItem,
        missed,
      },
    },
    null,
    1
  )}\n`
);
