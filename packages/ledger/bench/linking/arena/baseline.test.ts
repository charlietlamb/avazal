import { expect, test } from "bun:test";
import { Effect, Layer } from "effect";
import { FakeJudgeLive } from "../../../src/links/fake-judge";
import { LinkJudge } from "../../../src/links/judge";
import { LinkEmbedder } from "../../../src/links/semantic";
import { pairedSuite } from "../paired-suite";
import { asOfView } from "./as-of-view";
import { baselineDecisions } from "./baseline";

const ANCHOR = /github:.*\/(pull|issues)\//u;
const flat = Layer.succeed(
  LinkEmbedder,
  LinkEmbedder.of({
    model: "flat",
    embed: (texts) => Effect.succeed(texts.map(() => new Float32Array([1, 0]))),
  })
);

test("an external shortlist replaces the baseline's candidate groups, in order and as of the focal", async () => {
  const { world, messages } = pairedSuite("dev");
  const [focal] = messages;
  if (!focal) {
    throw new Error("no focal message");
  }
  const view = asOfView(world.inputs, world.set.people, focal);
  const visible = view.events
    .filter(({ subject }) => ANCHOR.test(subject))
    .map(({ subject }) => subject);
  const later = world.inputs.find(
    (input) =>
      input.organizationId === focal.organizationId &&
      !view.events.some(({ subject }) => subject === input.subject)
  );
  const decide = (shortlist?: readonly string[]) =>
    Effect.runPromise(
      LinkJudge.pipe(
        Effect.flatMap((jev) => baselineDecisions(focal, view, jev, shortlist)),
        Effect.provide(Layer.merge(FakeJudgeLive, flat))
      )
    );
  const targets = [...visible, ...(later ? [later.subject] : [])];
  const picked = await decide(targets);
  expect(picked.every(({ target }) => visible.includes(target))).toBe(true);
  expect(await decide([])).toEqual([]);
});
