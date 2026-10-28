import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { CanvasTestLive, canvasFixture } from "./canvas-harness";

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
          if (plan._tag === "Ready") {
            expect(plan.steps).toHaveLength(1);
            expect(plan.steps[0]?._tag).toBe(
              mode === 4 ? "ReplaceDocument" : "Append"
            );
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
          expect(afterCalls - beforeCalls).toBe(plan._tag === "Ready" ? 1 : 0);
          expect(yield* source.read(caller, id)).toEqual(expected);
        }
        expect(modes.size).toBe(5);
      })
  );
});
