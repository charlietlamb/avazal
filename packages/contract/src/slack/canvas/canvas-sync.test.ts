import { expect } from "bun:test";
import type { CanvasSnapshot } from "@avazal/slack/canvas/canvas-contract";
import shapes from "@avazal/slack/testing/fixtures/canvas-shapes.json";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { CanvasTestLive, canvasFixture } from "./canvas-harness";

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

const sentMarkdown = ({ fake, id }: Fixture) =>
  Effect.map(fake.requests(), (requests) =>
    requests
      .filter(
        (request) =>
          request.method === "canvases.edit" && request.params.canvas_id === id
      )
      .map((request) => String(request.params.changes))
  );

const write = (
  fixture: Fixture,
  base: CanvasSnapshot,
  local: CanvasSnapshot,
  bodyWrite: "append-only" | "replace-document" = "replace-document"
) =>
  Effect.gen(function* () {
    const { source, caller, id } = fixture;
    const plan = yield* source.plan(caller, id, { base, local, bodyWrite });
    if (plan._tag === "Ready") {
      yield* Effect.forEach(plan.steps, (step) =>
        source.applyStep(caller, id, step)
      );
    }
    const verified = yield* source.verify(caller, id, local);
    return { plan, ...verified };
  });

const SEEDED = [
  "## Plan",
  "",
  "Owner <@U0123ABC> in <#C024BE91L>",
  "",
  "::: {.callout}",
  "Inside the callout with <@U0999XYZ>",
  ":::",
  "",
  "* [ ] todo",
  "* [x] done",
].join("\n");

it.live(CanvasTestLive)("canvas sync with Slack elements", (it) => {
  it.effect("writes every writable shape and verifies the readback", () =>
    Effect.gen(function* () {
      for (const shape of shapes.filter((entry) => entry.write === "ok")) {
        const fixture = yield* canvasFixture("Seed");
        const local = { title: "Plan", markdown: shape.markdown };
        const result = yield* write(fixture, fixture.base, local);
        expect([shape.name, result.plan._tag, result.matches]).toEqual([
          shape.name,
          "Ready",
          true,
        ]);
        expect(
          (yield* fixture.source.plan(fixture.caller, fixture.id, {
            base: result.snapshot,
            local,
          }))._tag
        ).toBe("Unchanged");
      }
    })
  );

  it.effect("refuses shapes Slack cannot store without any edit call", () =>
    Effect.gen(function* () {
      for (const shape of shapes.filter((entry) => entry.write !== "ok")) {
        const fixture = yield* canvasFixture("Seed");
        const result = yield* write(fixture, fixture.base, {
          title: "Plan",
          markdown: shape.markdown,
        });
        expect([shape.name, result.plan._tag]).toEqual([
          shape.name,
          "Unsupported",
        ]);
        expect(yield* editCalls(fixture)).toBe(0);
        expect(result.snapshot).toEqual(fixture.base);
      }
    })
  );

  it.effect("appends to every shape and verifies the readback", () =>
    Effect.gen(function* () {
      for (const shape of shapes) {
        const fixture = yield* canvasFixture(shape.markdown);
        const result = yield* write(
          fixture,
          fixture.base,
          {
            title: "Plan",
            markdown: `${shape.markdown}\n\nAdded ![](@U0123ABC)`,
          },
          "append-only"
        );
        expect([shape.name, result.plan._tag, result.matches]).toEqual([
          shape.name,
          "Ready",
          true,
        ]);
        expect(result.snapshot.markdown).toBe(
          `${shape.markdown}\n\nAdded <@U0123ABC>`
        );
      }
    })
  );

  it.effect("edits inside a callout and keeps every token", () =>
    Effect.gen(function* () {
      const fixture = yield* canvasFixture(SEEDED);
      const local = {
        title: "Plan",
        markdown: SEEDED.replace("Inside the callout", "Edited callout"),
      };
      const result = yield* write(fixture, fixture.base, local);
      expect(result.plan._tag).toBe("Ready");
      expect(result.matches).toBe(true);
      expect(result.snapshot.markdown).toBe(local.markdown);
      expect(yield* sentMarkdown(fixture)).toEqual([
        JSON.stringify([
          {
            operation: "replace",
            document_content: {
              type: "markdown",
              markdown: local.markdown,
            },
          },
        ]),
      ]);
    })
  );

  it.effect("edits text next to tokens and outside the callout", () =>
    Effect.gen(function* () {
      const fixture = yield* canvasFixture(SEEDED);
      const local = {
        title: "Plan",
        markdown: SEEDED.replace("Owner ", "Lead ").replace(
          "* [ ] todo",
          "* [x] todo"
        ),
      };
      const result = yield* write(fixture, fixture.base, local);
      expect([result.plan._tag, result.matches]).toEqual(["Ready", true]);
      expect(result.snapshot.markdown).toBe(local.markdown);
    })
  );

  it.effect("moves a paragraph out of a callout", () =>
    Effect.gen(function* () {
      const fixture = yield* canvasFixture(SEEDED);
      const local = {
        title: "Plan",
        markdown: SEEDED.replace(
          "::: {.callout}\nInside the callout with <@U0999XYZ>\n:::",
          "Inside the callout with <@U0999XYZ>"
        ),
      };
      const result = yield* write(fixture, fixture.base, local);
      expect([result.plan._tag, result.matches]).toEqual(["Ready", true]);
      expect(result.snapshot.markdown).not.toContain(":::");
    })
  );

  it.effect("renames a canvas that holds callouts and tokens", () =>
    Effect.gen(function* () {
      const fixture = yield* canvasFixture(SEEDED);
      const local = { title: "Renamed", markdown: SEEDED };
      const result = yield* write(fixture, fixture.base, local, "append-only");
      expect(result.plan).toEqual({
        _tag: "Ready",
        remote: fixture.base,
        steps: [{ _tag: "Rename", title: "Renamed" }],
      });
      expect(result.matches).toBe(true);
      expect(result.snapshot).toEqual(local);
    })
  );

  it.effect("detects a concurrent Slack edit before writing", () =>
    Effect.gen(function* () {
      const fixture = yield* canvasFixture(SEEDED);
      yield* fixture.source.applyStep(fixture.caller, fixture.id, {
        _tag: "Append",
        markdown: "Their edit with ![](@U0123ABC)",
      });
      const before = yield* editCalls(fixture);
      const plan = yield* fixture.source.plan(fixture.caller, fixture.id, {
        base: fixture.base,
        local: { title: "Plan", markdown: SEEDED.replace("todo", "ours") },
        bodyWrite: "replace-document",
      });
      expect(plan._tag).toBe("Conflict");
      expect(plan._tag === "Conflict" && plan.remote.markdown).toBe(
        `${SEEDED}\n\nTheir edit with <@U0123ABC>`
      );
      expect(yield* editCalls(fixture)).toBe(before);
    })
  );

  it.effect(
    "treats an equivalent remote mention syntax as already applied",
    () =>
      Effect.gen(function* () {
        const fixture = yield* canvasFixture("Owner <@U0123ABC>");
        const plan = yield* fixture.source.plan(fixture.caller, fixture.id, {
          base: { title: "Plan", markdown: "Owner" },
          local: { title: "Plan", markdown: "Owner ![](@U0123ABC)" },
          bodyWrite: "replace-document",
        });
        expect(plan._tag).toBe("Unchanged");
      })
  );

  it.effect("refuses edits that Slack would reject or flatten", () =>
    Effect.gen(function* () {
      for (const markdown of [
        "> - quoted list",
        "#### Deep heading",
        "::: {.callout}\n| A |\n| - |\n| 1 |\n:::",
        "::: {.callout}\n::: {.callout}\nx\n:::\n:::",
        "Due ![](slack_date:2026-10-26)",
        "3. third\n4. fourth",
        "Escaped \\_not italic\\_",
        "See ![a.png](https://example.slack.com/files/U1/F1/a.png) inline",
        "<b>bold</b>",
      ]) {
        const fixture = yield* canvasFixture(SEEDED);
        const result = yield* write(fixture, fixture.base, {
          title: "Plan",
          markdown,
        });
        expect([markdown, result.plan._tag]).toEqual([markdown, "Unsupported"]);
        expect(yield* editCalls(fixture)).toBe(0);
      }
    })
  );

  it.effect("Slack itself rejects a list inside a quote", () =>
    Effect.gen(function* () {
      const fixture = yield* canvasFixture(SEEDED);
      const error = yield* fixture.source
        .applyStep(fixture.caller, fixture.id, {
          _tag: "ReplaceDocument",
          markdown: "> - quoted list",
        })
        .pipe(Effect.flip);
      expect(error._tag === "SlackApiError" && error.error).toBe(
        "canvas_editing_failed"
      );
      expect(
        (yield* fixture.source.read(fixture.caller, fixture.id)).markdown
      ).toBe(SEEDED);
    })
  );
});
