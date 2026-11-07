import { describe, expect, test } from "bun:test";
import {
  canvasEditError,
  storedCanvasMarkdown,
} from "@avazal/fakes/slack/canvas/canvas-markdown";
import {
  type CanvasSnapshot,
  verifiesCanvas,
} from "@avazal/slack/canvas/canvas-contract";
import {
  canvasWriteIssue,
  slackEditMarkdown,
} from "@avazal/slack/canvas/canvas-profile";
import live from "@avazal/slack/testing/fixtures/canvas-live.json";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { CanvasTestLive, canvasFixture } from "./canvas-harness";

interface SlackResult {
  readonly error?: string;
  readonly output?: string;
}

interface LiveProbe extends SlackResult {
  readonly input: string;
  readonly name: string;
  readonly payload?: string;
  readonly payloadResult?: SlackResult;
}

const probes: readonly LiveProbe[] = live;
const RICH = { richWrites: true };
const DOMAIN = "example";

const REFUSALS: Readonly<Record<string, string>> = {
  h4: "Slack refuses headings below level 3",
  br: "Slack shows raw HTML as literal text",
  html: "Slack shows raw HTML as literal text",
  "ordered-start": "Slack renumbers numbered lists from 1",
  "date-embed": "Slack refuses date chips",
  "date-embed-alone": "Slack refuses date chips",
  "file-image-inline": "Slack turns images inside text into links",
  image: "Only images stored in Slack",
  unfurl: "Only images stored in Slack",
  escapes: "Slack drops backslash escapes",
};

const LITERAL_HTML = new Set(["br", "html"]);

const snapshot = (markdown: string): CanvasSnapshot => ({
  title: "Plan",
  markdown,
});

const slackResult = ({ error, output }: SlackResult): SlackResult =>
  error === undefined ? { output } : { error };

const fakeResult = (markdown: string): SlackResult => {
  const error = canvasEditError(markdown);
  return error === undefined
    ? { output: storedCanvasMarkdown(markdown, DOMAIN) }
    : { error: `Error: canvases.edit failed: ${error}` };
};

const avazalResult = (probe: LiveProbe) => probe.payloadResult ?? probe;

const roundTrips = (probe: LiveProbe) => {
  const { output } = avazalResult(probe);
  return (
    output !== undefined &&
    verifiesCanvas(snapshot(output), snapshot(probe.input))
  );
};

const named = probes.map((probe) => [probe.name, probe] as const);
const probe = (name: string) => {
  const found = probes.find((entry) => entry.name === name);
  if (found === undefined) {
    throw new Error(`missing live probe ${name}`);
  }
  return found;
};

describe("slack fake against the live capture", () => {
  test.each(named)("%s exports what Slack exported", (_, entry) => {
    expect(fakeResult(entry.input)).toEqual(slackResult(entry));
    if (entry.payload !== undefined) {
      expect(fakeResult(entry.payload)).toEqual(
        slackResult(entry.payloadResult ?? {})
      );
    }
  });
});

describe("canvas write profile against the live capture", () => {
  test.each(named)("%s is planned from Slack's real behaviour", (_, entry) => {
    expect(slackEditMarkdown(entry.input)).toBe(entry.payload ?? entry.input);
    const issue = canvasWriteIssue(entry.input, RICH);
    expect([entry.name, issue === undefined]).toEqual([
      entry.name,
      roundTrips(entry) && !LITERAL_HTML.has(entry.name),
    ]);
    const reason = REFUSALS[entry.name];
    if (reason === undefined) {
      expect(issue).toBeUndefined();
    } else {
      expect(issue).toContain(reason);
    }
  });

  test("covers dates, columns, Slack images and user cards", () => {
    for (const name of [
      "date",
      "date-link",
      "date-embed",
      "layout",
      "layout-tight",
      "file-image",
      "file-image-column",
      "file-image-inline",
      "user-card",
      "callout-tight",
      "source-seed",
    ]) {
      expect(probe(name).name).toBe(name);
    }
  });
});

it.live(CanvasTestLive)("live probe shapes through the fake", (it) => {
  it.effect("writes every accepted probe and reads back Slack's export", () =>
    Effect.gen(function* () {
      for (const entry of probes) {
        const fixture = yield* canvasFixture("Seed");
        const local = snapshot(entry.input);
        const plan = yield* fixture.source.plan(fixture.caller, fixture.id, {
          base: fixture.base,
          local,
          bodyWrite: "replace-document",
        });
        if (REFUSALS[entry.name] !== undefined) {
          expect([entry.name, plan._tag]).toEqual([entry.name, "Unsupported"]);
          continue;
        }
        expect([entry.name, plan._tag]).toEqual([entry.name, "Ready"]);
        if (plan._tag === "Ready") {
          yield* Effect.forEach(plan.steps, (step) =>
            fixture.source.applyStep(fixture.caller, fixture.id, step)
          );
        }
        const verified = yield* fixture.source.verify(
          fixture.caller,
          fixture.id,
          local
        );
        expect([entry.name, verified]).toEqual([
          entry.name,
          {
            matches: true,
            snapshot: snapshot(avazalResult(entry).output ?? ""),
          },
        ]);
      }
    })
  );
});

it.live(CanvasTestLive)("live source checks through the fake", (it) => {
  const seed = probe("source-seed").output ?? "";

  const write = (
    fixture: Effect.Effect.Success<ReturnType<typeof canvasFixture>>,
    base: CanvasSnapshot,
    local: CanvasSnapshot,
    bodyWrite: "append-only" | "replace-document"
  ) =>
    Effect.gen(function* () {
      const plan = yield* fixture.source.plan(fixture.caller, fixture.id, {
        base,
        local,
        bodyWrite,
      });
      if (plan._tag === "Ready") {
        yield* Effect.forEach(plan.steps, (step) =>
          fixture.source.applyStep(fixture.caller, fixture.id, step)
        );
      }
      const verified = yield* fixture.source.verify(
        fixture.caller,
        fixture.id,
        local
      );
      return { plan: plan._tag, ...verified };
    });

  it.effect(
    "edits inside a callout, next to tokens, appends, renames and detects conflicts",
    () =>
      Effect.gen(function* () {
        const fixture = yield* canvasFixture(seed, false, undefined, 2);
        const base = yield* fixture.source.read(fixture.caller, fixture.id);
        expect(base).toEqual(snapshot(seed));

        const inside = snapshot(
          seed.replace("Inside the callout", "Edited callout")
        );
        const edited = yield* write(fixture, base, inside, "replace-document");
        expect([edited.plan, edited.matches]).toEqual(["Ready", true]);

        const tokens = snapshot(inside.markdown.replace("Owner ", "Lead "));
        const tokenEdit = yield* write(
          fixture,
          edited.snapshot,
          tokens,
          "replace-document"
        );
        expect([tokenEdit.plan, tokenEdit.matches]).toEqual(["Ready", true]);
        expect(tokenEdit.snapshot).toEqual(tokens);

        const appended = snapshot(`${tokens.markdown}\n\nAppended paragraph`);
        const append = yield* write(
          fixture,
          tokenEdit.snapshot,
          appended,
          "append-only"
        );
        expect([append.plan, append.matches]).toEqual(["Ready", true]);

        const renamed = { ...append.snapshot, title: "Plan renamed" };
        const rename = yield* write(
          fixture,
          append.snapshot,
          renamed,
          "append-only"
        );
        expect([rename.plan, rename.matches]).toEqual(["Ready", true]);
        expect(rename.snapshot).toEqual(renamed);

        yield* fixture.source.applyStep(fixture.caller, fixture.id, {
          _tag: "Append",
          markdown: "Concurrent edit",
        });
        const conflict = yield* fixture.source.plan(
          fixture.caller,
          fixture.id,
          {
            base: rename.snapshot,
            local: {
              ...rename.snapshot,
              markdown: `${rename.snapshot.markdown}\n\nOurs`,
            },
          }
        );
        expect(conflict._tag).toBe("Conflict");
      })
  );

  it.effect("keeps line breaks and callouts that Slack would flatten", () =>
    Effect.gen(function* () {
      const fixture = yield* canvasFixture("Seed");
      const local = snapshot(
        "Intro line\nsecond line\n::: {.callout}\nMiddle\n:::\nOutro"
      );
      const result = yield* write(
        fixture,
        fixture.base,
        local,
        "replace-document"
      );
      expect([result.plan, result.matches]).toEqual(["Ready", true]);
      expect(result.snapshot.markdown).toBe(
        "Intro line\nsecond line\n\n::: {.callout}\nMiddle\n:::\n\nOutro"
      );
    })
  );
});
