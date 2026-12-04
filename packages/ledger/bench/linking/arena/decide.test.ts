import { expect, test } from "bun:test";
import { Effect, Layer } from "effect";
import { JudgeError, LinkJudge } from "../../../src/links/judge";
import { LinkEmbedder } from "../../../src/links/semantic";
import { pairedSuite } from "../paired-suite";
import { asOfView } from "./as-of-view";
import baseline from "./baseline";
import type { LinkApproach } from "./contract";
import { decideRow } from "./decide";
import { scoreArena } from "./score";

const { world, messages } = pairedSuite("dev");
const flat = Layer.succeed(
  LinkEmbedder,
  LinkEmbedder.of({
    model: "flat",
    embed: (texts) => Effect.succeed(texts.map(() => new Float32Array([1, 0]))),
  })
);
const broken = Layer.succeed(
  LinkJudge,
  LinkJudge.of({
    model: "broken",
    decide: () => Effect.fail(new JudgeError({ reason: "upstream 500" })),
  })
);
const controls = messages.filter(
  (focal) =>
    !world.truth.links.some(({ fromSubject }) => fromSubject === focal.subject)
);

const rowsOf = (approach: LinkApproach) =>
  Effect.runPromise(
    LinkJudge.pipe(
      Effect.flatMap((jev) =>
        Effect.forEach(messages, (focal) =>
          decideRow(
            approach,
            focal,
            asOfView(world.inputs, world.set.people, focal),
            jev
          )
        )
      ),
      Effect.provide(Layer.merge(broken, flat))
    )
  );

const swallowing: LinkApproach = {
  name: "swallowing",
  version: "1",
  decide: (focal, _view, jev) =>
    jev.decide({ focal: focal.subject }, []).pipe(Effect.either, Effect.as([])),
};

test("a judge failure the approach swallows still fails its row", async () => {
  const rows = await rowsOf(swallowing);
  expect(rows.every(({ failure }) => failure !== undefined)).toBe(true);
  expect(rows.every(({ failedCalls }) => failedCalls === 1)).toBe(true);
  const all = scoreArena(world, () => "f", rows).slices.all;
  expect(all?.failed).toBe(messages.length);
  expect(all?.exact.negativeControls).toBe(0);
});

test("baseline judge failures surface as failed rows, never as abstaining controls", async () => {
  const rows = await rowsOf(baseline);
  const judged = rows.filter(({ failedCalls }) => failedCalls > 0);
  expect(judged.length).toBeGreaterThan(0);
  expect(judged.every(({ failure }) => failure !== undefined)).toBe(true);
  const score = scoreArena(world, () => "f", rows);
  const failedControls = rows.filter(
    ({ focal, failure }) =>
      failure !== undefined && controls.some((c) => c.subject === focal.subject)
  ).length;
  expect(score.slices.all?.exact.negativeControls).toBe(
    controls.length - failedControls
  );
  expect(score.slices.all?.exact.failed).toBe(score.failed);
});
