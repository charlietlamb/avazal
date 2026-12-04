import { Effect, Layer } from "effect";
import { FakeJudgeLive } from "../../src/links/fake-judge";
import { LinkPolicyDefault } from "../../src/links/policy";
import { hardWorld, runOn } from "./run-hard";

const world = hardWorld(400);
const { result } = await Effect.runPromise(
  runOn(world, {}).pipe(
    Effect.provide(Layer.merge(LinkPolicyDefault, FakeJudgeLive))
  )
);
const bySubject = new Map<string, (typeof world.inputs)[number][]>();
for (const input of world.inputs) {
  bySubject.set(input.subject, [...(bySubject.get(input.subject) ?? []), input]);
}
const evidence = process.argv[2] ?? "paraphrase";
let shown = 0;
for (const link of world.truth.links) {
  if (link.evidence !== evidence || world.truth.splitOf(link.fromSubject) !== "test") {
    continue;
  }
  const hit = result.decisions.some(
    (d) => d.target === link.to && d.source === link.fromSubject
  );
  if (hit || shown >= 3) {
    continue;
  }
  shown += 1;
  const from = world.inputs.find((input) => input.subject === link.fromSubject);
  const to = bySubject.get(link.to)?.[0];
  const groups = result.decisions
    .filter((d) => d.source === link.fromSubject)
    .map((d) => [d.kind, d.target, Math.round(d.feature * 100) / 100]);
  process.stdout.write(
    `${JSON.stringify(
      {
        link,
        from: { type: from?.type, title: from?.title, text: from?.text?.slice(0, 500), data: from?.data, actor: from?.actor },
        to: { type: to?.type, title: to?.title, text: to?.text?.slice(0, 300), actor: to?.actor, at: to?.occurredAt },
        fromAt: from?.occurredAt,
        groups,
      },
      null,
      1
    )}\n`
  );
}
