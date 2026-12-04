import { expect, test } from "bun:test";
import { Effect } from "effect";
import type { Group } from "../../src/links/candidates";
import { LinkEmbedder } from "../../src/links/semantic";
import { makeRegressionCorpus } from "./corpora/synthetic/regression";
import { worldOf } from "./corpus";
import { regressionCandidates } from "./regression-candidates";

const fixture = makeRegressionCorpus("dev");
const [root] = fixture.exposedAt.keys();
const world = worldOf({
  ...fixture,
  events: fixture.events.map((event) =>
    event.source === "slack"
      ? { ...event, input: { ...event.input, text: "It still happens." } }
      : event
  ),
});
const report = world.truth.links.find(
  ({ source, cls }) => source === root && cls === "thread→pr"
);
const reportPrs = (groups: readonly Group[]) =>
  groups.find(({ source, kind }) => source.subject === root && kind === "pr")
    ?.candidates ?? [];

test("recent SHA-backed deploy reaches a PR merged before the window, without labels", async () => {
  const unlabelled = worldOf({
    ...world.set,
    links: [],
    shared: [],
    workItems: [],
  });
  const candidate = (windowHours: number) =>
    Effect.runPromise(regressionCandidates(unlabelled, { windowHours }));
  const recent = reportPrs(await candidate(1));
  const earlier = reportPrs(await candidate(0.5));
  expect(recent.some(({ target }) => target.subject === report?.to)).toBe(true);
  expect(earlier.some(({ target }) => target.subject === report?.to)).toBe(
    false
  );
  expect(await candidate(1)).toEqual(
    await Effect.runPromise(regressionCandidates(world, { windowHours: 1 }))
  );
});

test("post-merge neighbors do not include later merges or unmerged pulls", async () => {
  const groups = (neighbours: boolean) =>
    Effect.runPromise(
      regressionCandidates(world, { neighbours, windowHours: 6 })
    );
  const base = new Set(
    reportPrs(await groups(false)).map(({ target }) => target.subject)
  );
  const expanded = reportPrs(await groups(true));
  const extra = expanded.filter(({ target }) => !base.has(target.subject));
  const sourceAt =
    world.inputs.find(({ subject }) => subject === root)?.occurredAt ?? "";
  expect(extra.length).toBe(2);
  for (const { target } of extra) {
    expect(target.mergedAt).toBeLessThan(Date.parse(sourceAt));
  }
  expect(new Set(expanded.map(({ target }) => target.subject)).size).toBe(
    expanded.length
  );
});

test("providing an embedder adds semantic candidates to the same group port", async () => {
  const [without, withEmbeddings] = await Effect.runPromise(
    Effect.all([
      regressionCandidates(world, { neighbours: false }),
      regressionCandidates(world, { neighbours: false }).pipe(
        Effect.provideService(LinkEmbedder, {
          model: "fixture",
          embed: (texts) => Effect.succeed(texts.map(() => Float32Array.of(1))),
        })
      ),
    ])
  );
  expect(
    reportPrs(without).some(({ target }) => target.subject === report?.to)
  ).toBe(false);
  expect(
    reportPrs(withEmbeddings).some(
      ({ target, semantic }) => target.subject === report?.to && semantic === 1
    )
  ).toBe(true);
});
