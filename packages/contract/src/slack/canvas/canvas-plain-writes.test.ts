import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { canvasFixture, PlainCanvasTestLive } from "./canvas-harness";

const MENTIONS_OFF =
  "Mentions, dates and @here can't be saved to Slack from Avazal yet. Your draft is preserved.";
const CALLOUTS_OFF =
  "Callouts can't be saved to Slack from Avazal yet. Your draft is preserved.";

const RICH = [
  "Owner <@U0123ABC> in <#C024BE91L>",
  "",
  "::: {.callout}",
  "Inside the callout",
  ":::",
].join("\n");

type Fixture = Effect.Effect.Success<ReturnType<typeof canvasFixture>>;

const editCalls = ({ fake, id }: Fixture) =>
  Effect.map(
    fake.requests(),
    (requests) =>
      requests.filter(
        (request) =>
          request.method === "canvases.edit" && request.params.canvas_id === id
      ).length
  );

it.live(PlainCanvasTestLive)("canvas writes with rich writes off", (it) => {
  it.effect("refuses new tokens and callouts without calling Slack", () =>
    Effect.gen(function* () {
      for (const [markdown, reason] of [
        ["Owner <@U0123ABC>", MENTIONS_OFF],
        ["See <#C024BE91L>", MENTIONS_OFF],
        ["Owner ![](@U0123ABC)", MENTIONS_OFF],
        ["<!here> standup", MENTIONS_OFF],
        ["Due <!date^1792922400^{date_short}|26 Oct>", MENTIONS_OFF],
        ["::: {.callout}\nNote\n:::", CALLOUTS_OFF],
      ] as const) {
        const fixture = yield* canvasFixture("Before");
        for (const bodyWrite of ["replace-document", "append-only"] as const) {
          const local = {
            title: "Plan",
            markdown:
              bodyWrite === "append-only" ? `Before\n\n${markdown}` : markdown,
          };
          expect(
            yield* fixture.source.plan(fixture.caller, fixture.id, {
              base: fixture.base,
              local,
              bodyWrite,
            })
          ).toEqual({ _tag: "Unsupported", reason });
        }
        expect(yield* editCalls(fixture)).toBe(0);
        expect(yield* fixture.source.read(fixture.caller, fixture.id)).toEqual(
          fixture.base
        );
      }
    })
  );

  it.effect("refuses re-sending a document that holds tokens or callouts", () =>
    Effect.gen(function* () {
      const fixture = yield* canvasFixture(RICH);
      const plan = yield* fixture.source.plan(fixture.caller, fixture.id, {
        base: fixture.base,
        local: { title: "Plan", markdown: RICH.replace("Inside", "Edited") },
        bodyWrite: "replace-document",
      });
      expect(plan).toEqual({ _tag: "Unsupported", reason: MENTIONS_OFF });
      expect(yield* editCalls(fixture)).toBe(0);
    })
  );

  it.effect("appends plain text to a canvas with tokens and callouts", () =>
    Effect.gen(function* () {
      const fixture = yield* canvasFixture(RICH);
      const local = { title: "Plan", markdown: `${RICH}\n\nPlain addition` };
      const plan = yield* fixture.source.plan(fixture.caller, fixture.id, {
        base: fixture.base,
        local,
      });
      expect(plan._tag === "Ready" && plan.steps).toEqual([
        { _tag: "Append", markdown: "Plain addition" },
      ]);
      if (plan._tag === "Ready") {
        yield* Effect.forEach(plan.steps, (step) =>
          fixture.source.applyStep(fixture.caller, fixture.id, step)
        );
      }
      expect(
        yield* fixture.source.verify(fixture.caller, fixture.id, local)
      ).toEqual({ matches: true, snapshot: local });
      expect(yield* editCalls(fixture)).toBe(1);
    })
  );

  it.effect("still replaces and renames plain documents", () =>
    Effect.gen(function* () {
      const fixture = yield* canvasFixture("## Plan\n\n- [ ] todo");
      const local = { title: "Renamed", markdown: "## Plan\n\n- [x] todo" };
      const plan = yield* fixture.source.plan(fixture.caller, fixture.id, {
        base: fixture.base,
        local,
        bodyWrite: "replace-document",
      });
      expect(plan._tag === "Ready" && plan.steps).toEqual([
        { _tag: "ReplaceDocument", markdown: "## Plan\n\n- [x] todo" },
        { _tag: "Rename", title: "Renamed" },
      ]);
      if (plan._tag === "Ready") {
        yield* Effect.forEach(plan.steps, (step) =>
          fixture.source.applyStep(fixture.caller, fixture.id, step)
        );
      }
      expect(
        (yield* fixture.source.verify(fixture.caller, fixture.id, local))
          .matches
      ).toBe(true);
    })
  );
});
