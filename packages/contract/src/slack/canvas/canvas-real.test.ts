import { describe, expect, test } from "bun:test";
import { verifiesCanvas } from "@avazal/slack/canvas/canvas-contract";
import {
  canvasReadIssue,
  canvasStructure,
  canvasWriteIssue,
} from "@avazal/slack/canvas/canvas-profile";
import realCanvases from "@avazal/slack/testing/fixtures/canvas-real.json";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import {
  CanvasTestLive,
  canvasFixture,
  PlainCanvasTestLive,
} from "./canvas-harness";

const snapshot = (markdown: string) => ({ title: "Plan", markdown });
const real = (name: string) =>
  realCanvases.find((canvas) => canvas.name === name)?.markdown ?? "";
const named = realCanvases.map((canvas) => [canvas.name, canvas] as const);

const PLAIN_REFUSALS: Readonly<Record<string, string | undefined>> = {
  "spec-callout-dates": "Dates can't be saved to Slack from Avazal yet",
  "planning-checklists":
    "Mentions, dates and @here can't be saved to Slack from Avazal yet",
  "notes-code-divider": undefined,
  "roadmap-layout-images":
    "Mentions, dates and @here can't be saved to Slack from Avazal yet",
};

const RICH_REFUSALS: Readonly<Record<string, string | undefined>> = {
  "spec-callout-dates":
    "Slack refuses date chips sent through its API, so edit dates in Slack",
};

const SLACK_IMAGE_ALT = /!\[[^\]]*\]\((https:\/\/[^/]+\/files\/)/g;
const slackStored = (markdown: string) =>
  markdown.replaceAll(SLACK_IMAGE_ALT, "![]($1");

describe("real Slack canvas exports", () => {
  test.each(named)("%s is understood and verifiable", (_, canvas) => {
    expect(canvasReadIssue(canvas.markdown)).toBeUndefined();
    expect(canvasStructure(canvas.markdown)).toBeDefined();
    expect(
      verifiesCanvas(
        snapshot(canvas.markdown),
        snapshot(`${canvas.markdown}\n`)
      )
    ).toBe(true);
    expect(canvasWriteIssue(canvas.markdown, { richWrites: true })).toBe(
      RICH_REFUSALS[canvas.name]
    );
    expect(canvasWriteIssue(canvas.markdown, { richWrites: false })).toBe(
      PLAIN_REFUSALS[canvas.name]
    );
  });

  test("verification notices a moved date, a changed image and a dropped column", () => {
    const spec = real("spec-callout-dates");
    const roadmap = real("roadmap-layout-images");
    for (const [remote, local] of [
      [spec.replace("slack_date:2026-10-27", "slack_date:2026-10-28"), spec],
      [roadmap.replace("F0000000029", "F0000000099"), roadmap],
      [
        roadmap
          .replace("::: {.layout}\n::: {.column}\n", "")
          .replace(":::\n:::\n", ""),
        roadmap,
      ],
      [spec.replace("![](slack_date:2026-10-27)", ""), spec],
    ] as const) {
      expect(remote).not.toBe(local);
      expect(verifiesCanvas(snapshot(remote), snapshot(local))).toBe(false);
    }
  });

  test("columns refuse with their own reason when rich writes are off", () => {
    expect(
      canvasWriteIssue(
        "::: {.layout}\n::: {.column}\nLeft\n:::\n::: {.column}\nRight\n:::\n:::",
        { richWrites: false }
      )
    ).toBe("Columns can't be saved to Slack from Avazal yet");
    expect(
      canvasWriteIssue(
        "![image.png](https://example.slack.com/files/U1/F1/image.png)",
        { richWrites: false }
      )
    ).toBe("Images can't be saved to Slack from Avazal yet");
  });
});

it.live(CanvasTestLive)("real canvases through the fake", (it) => {
  it.effect("reads each export and rewrites every writable one", () =>
    Effect.gen(function* () {
      for (const canvas of realCanvases) {
        const fixture = yield* canvasFixture(canvas.markdown);
        expect(yield* fixture.source.read(fixture.caller, fixture.id)).toEqual(
          snapshot(canvas.markdown)
        );
        const empty = yield* canvasFixture("Seed");
        const local = snapshot(canvas.markdown);
        const plan = yield* empty.source.plan(empty.caller, empty.id, {
          base: empty.base,
          local,
          bodyWrite: "replace-document",
        });
        const refusal = RICH_REFUSALS[canvas.name];
        if (refusal !== undefined) {
          expect(plan).toEqual({
            _tag: "Unsupported",
            reason: `${refusal}. Your draft is preserved.`,
          });
          continue;
        }
        expect([canvas.name, plan._tag]).toEqual([canvas.name, "Ready"]);
        if (plan._tag === "Ready") {
          yield* Effect.forEach(plan.steps, (step) =>
            empty.source.applyStep(empty.caller, empty.id, step)
          );
        }
        expect(
          yield* empty.source.verify(empty.caller, empty.id, local)
        ).toEqual({
          matches: true,
          snapshot: snapshot(slackStored(canvas.markdown)),
        });
      }
    })
  );

  it.effect("appends below date chips that cannot be rewritten", () =>
    Effect.gen(function* () {
      const markdown = real("spec-callout-dates");
      const fixture = yield* canvasFixture(markdown);
      const local = snapshot(`${markdown}\n\nFollow-up <@U0123ABC>`);
      const plan = yield* fixture.source.plan(fixture.caller, fixture.id, {
        base: fixture.base,
        local,
      });
      expect(plan._tag === "Ready" && plan.steps).toEqual([
        { _tag: "Append", markdown: "Follow-up <@U0123ABC>" },
      ]);
      if (plan._tag === "Ready") {
        yield* Effect.forEach(plan.steps, (step) =>
          fixture.source.applyStep(fixture.caller, fixture.id, step)
        );
      }
      expect(
        yield* fixture.source.verify(fixture.caller, fixture.id, local)
      ).toEqual({ matches: true, snapshot: local });
    })
  );

  it.effect("edits a column next to an image and verifies", () =>
    Effect.gen(function* () {
      const markdown = real("roadmap-layout-images");
      const fixture = yield* canvasFixture(markdown);
      const local = snapshot(
        markdown.replace("forest field cedar", "new forest field cedar")
      );
      const plan = yield* fixture.source.plan(fixture.caller, fixture.id, {
        base: fixture.base,
        local,
        bodyWrite: "replace-document",
      });
      expect(plan._tag).toBe("Ready");
      if (plan._tag === "Ready") {
        yield* Effect.forEach(plan.steps, (step) =>
          fixture.source.applyStep(fixture.caller, fixture.id, step)
        );
      }
      expect(
        yield* fixture.source.verify(fixture.caller, fixture.id, local)
      ).toEqual({
        matches: true,
        snapshot: snapshot(slackStored(local.markdown)),
      });
    })
  );
});

it.live(PlainCanvasTestLive)("real canvases with rich writes off", (it) => {
  it.effect("refuses rewriting rich canvases but appends plain text", () =>
    Effect.gen(function* () {
      for (const canvas of realCanvases) {
        const fixture = yield* canvasFixture(canvas.markdown);
        const rewrite = yield* fixture.source.plan(fixture.caller, fixture.id, {
          base: fixture.base,
          local: snapshot(`${canvas.markdown} edited`),
          bodyWrite: "replace-document",
        });
        const refusal = PLAIN_REFUSALS[canvas.name];
        expect(rewrite).toEqual(
          refusal === undefined
            ? expect.objectContaining({ _tag: "Ready" })
            : {
                _tag: "Unsupported",
                reason: `${refusal}. Your draft is preserved.`,
              }
        );
        const appended = yield* fixture.source.plan(
          fixture.caller,
          fixture.id,
          {
            base: fixture.base,
            local: snapshot(`${canvas.markdown}\n\nPlain note`),
          }
        );
        expect(appended._tag === "Ready" && appended.steps).toEqual([
          { _tag: "Append", markdown: "Plain note" },
        ]);
      }
    })
  );
});
