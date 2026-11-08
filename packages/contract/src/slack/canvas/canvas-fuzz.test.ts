import { expect } from "bun:test";
import { verifiesCanvas } from "@avazal/slack/canvas/canvas-contract";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { CanvasTestLive, canvasFixture } from "./canvas-harness";

const UNWRITABLE = /<!subteam|slack_date:/;

const random = (initial: number) => {
  let seed = initial;
  return () => {
    seed = (seed * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return seed;
  };
};

it.live(CanvasTestLive)("canvas adversarial model", (it) => {
  it.effect(
    "never infers exact section boundaries from a unique text match",
    () =>
      Effect.gen(function* () {
        const { source, caller, id, base, fake } = yield* canvasFixture(
          "Unique\n\nKeep this unchanged"
        );
        const plan = yield* source.plan(caller, id, {
          base,
          local: { ...base, markdown: "Edited\n\nKeep this unchanged" },
        });
        expect(plan._tag).toBe("Unsupported");
        expect(yield* source.read(caller, id)).toEqual(base);
        expect(
          (yield* fake.requests()).filter(
            (request) =>
              request.params.canvas_id === id &&
              request.method !== "canvases.getContent"
          )
        ).toEqual([]);
      })
  );

  it.effect(
    "detects a concurrent append through readback while retaining both additions",
    () =>
      Effect.gen(function* () {
        const { source, caller, id, base } = yield* canvasFixture("Original");
        const local = { ...base, markdown: "Original\n\nOur addition" };
        const plan = yield* source.plan(caller, id, { base, local });
        if (plan._tag !== "Ready") {
          return yield* Effect.die("expected append plan");
        }
        yield* source.applyStep(caller, id, {
          _tag: "Append",
          markdown: "Their addition",
        });
        yield* Effect.forEach(plan.steps, (step) =>
          source.applyStep(caller, id, step)
        );
        expect(yield* source.verify(caller, id, local)).toEqual({
          matches: false,
          snapshot: {
            title: "Plan",
            markdown: "Original\n\nTheir addition\n\nOur addition",
          },
        });
      })
  );

  it.effect(
    "seed 0xC0FFEE: 128 edits preserve state or return an explicit refusal",
    () =>
      Effect.gen(function* () {
        const next = random(0xc0_ff_ee);
        const { source, caller, id, fake } = yield* canvasFixture("Start");
        let expected = { title: "Plan", markdown: "Start" };
        const modes = new Set<number>();
        for (let index = 0; index < 128; index++) {
          const mode = next() % 5;
          modes.add(mode);
          const base = expected;
          const marker = `Step ${index} ${next()} 東京`;
          const local =
            mode === 0
              ? base
              : {
                  title: base.title,
                  markdown:
                    mode === 1 ? `${base.markdown}\n\n${marker}` : marker,
                };
          if (mode === 3) {
            yield* source.applyStep(caller, id, {
              _tag: "Append",
              markdown: "External",
            });
            expected = { ...base, markdown: `${base.markdown}\n\nExternal` };
          }
          const beforeCalls = (yield* fake.requests()).filter(
            (request) =>
              request.params.canvas_id === id &&
              request.method === "canvases.edit"
          ).length;
          const plan = yield* source.plan(caller, id, {
            base,
            local,
            bodyWrite: mode === 4 ? "replace-document" : "append-only",
          });
          const expectedTag = (
            ["Unchanged", "Ready", "Unsupported", "Conflict", "Ready"] as const
          )[mode];
          expect(plan._tag).toBe(expectedTag);
          if (plan._tag === "Ready" && mode !== 4) {
            expect(plan.steps).toHaveLength(1);
            expect(plan.steps[0]?._tag).toBe("Append");
          }
          if (plan._tag === "Ready") {
            yield* Effect.forEach(plan.steps, (step) =>
              source.applyStep(caller, id, step)
            );
            expected = local;
          }
          const afterCalls = (yield* fake.requests()).filter(
            (request) =>
              request.params.canvas_id === id &&
              request.method === "canvases.edit"
          ).length;
          expect(afterCalls - beforeCalls).toBe(
            plan._tag === "Ready" ? plan.steps.length : 0
          );
          expect(yield* source.read(caller, id)).toEqual(expected);
        }
        expect(modes.size).toBe(5);
      })
  );

  it.effect(
    "seed 0x5EED: 96 rewrites with tokens and callouts verify or refuse",
    () =>
      Effect.gen(function* () {
        const next = random(0x5e_ed);
        const pick = <A>(values: readonly A[]) =>
          values[next() % values.length] as A;
        const mention = () =>
          pick([
            "<@U0123ABC>",
            "<@U0999XYZ|maya>",
            "<#C024BE91L>",
            "<#C024BE91L|general>",
            "![](@U0123ABC)",
            "![](#C024BE91L)",
          ]);
        const broadcast = () =>
          pick([
            "<!here>",
            "<!channel>",
            "<!date^1792922400^{date_short}|26 Oct>",
          ]);
        const unwritable = () =>
          pick(["<!subteam^S0614TZR7|@design>", "![](slack_date:2026-10-26)"]);
        const inline = (index: number) =>
          `${pick(["Owner", "**Lead**", "_Note_", "Ping"])} ${mention()} ${index} 東京`;
        const block = (index: number): string =>
          pick([
            () => inline(index),
            () => `## Section ${index}`,
            () => `- [${pick([" ", "x"])}] ${inline(index)}`,
            () => `- ${inline(index)}\n- second ${index}`,
            () => `> ${inline(index)}`,
            () => `::: {.callout}\n${inline(index)}\n:::`,
            () =>
              `::: {.callout}\n\n${inline(index)}\n\n- one ${mention()}\n\n:::`,
            () => `Intro ${index}\n::: {.callout}\n${inline(index)}\n:::`,
            () => `${inline(index)} ${broadcast()}`,
            () => `${inline(index)}\nnext line ${index}`,
            () => `${inline(index)} ${unwritable()}`,
          ])();
        const fixture = yield* canvasFixture("Start");
        const { source, caller, id, fake } = fixture;
        let remote = fixture.base;
        let written = 0;
        let refused = 0;
        for (let index = 0; index < 96; index++) {
          const local = {
            title: "Plan",
            markdown: Array.from({ length: 1 + (next() % 4) }, (_, at) =>
              block(index * 10 + at)
            ).join("\n\n"),
          };
          const writable = !UNWRITABLE.test(local.markdown);
          const before = (yield* fake.requests()).length;
          const plan = yield* source.plan(caller, id, {
            base: remote,
            local,
            bodyWrite: "replace-document",
          });
          if (!writable) {
            expect(plan._tag).toBe("Unsupported");
            expect(
              (yield* fake.requests())
                .slice(before)
                .filter((request) => request.method === "canvases.edit")
            ).toHaveLength(0);
            expect(yield* source.read(caller, id)).toEqual(remote);
            refused++;
            continue;
          }
          expect(plan._tag).toBe("Ready");
          if (plan._tag === "Ready") {
            yield* Effect.forEach(plan.steps, (step) =>
              source.applyStep(caller, id, step)
            );
          }
          const verified = yield* source.verify(caller, id, local);
          expect(verified.matches).toBe(true);
          expect(
            verifiesCanvas(verified.snapshot, {
              ...local,
              markdown: `${local.markdown}\n\nExtra`,
            })
          ).toBe(false);
          remote = verified.snapshot;
          written++;
        }
        expect(written).toBeGreaterThan(20);
        expect(refused).toBeGreaterThan(10);
      })
  );
});
