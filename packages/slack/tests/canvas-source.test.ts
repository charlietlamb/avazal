import { expect } from "bun:test";
import { RateBudgets } from "@avazal/chat/rate-budgets";
import { makeSlackFake, SlackFake } from "@avazal/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/slack-fake/default-workspace";
import { it } from "@avazal/testing/effect-test";
import { FetchHttpClient } from "@effect/platform";
import { Duration, Effect, Layer, Option, Redacted } from "effect";
import { SlackCanvasSource, SlackCanvasSourceLive } from "../src/canvas-source";
import { SlackConfig } from "../src/config";
import { SlackWireLive } from "../src/wire";

const NoBudget = Layer.succeed(
  RateBudgets,
  RateBudgets.of({
    reserve: () => Effect.succeed(Duration.zero),
    penalize: () => Effect.void,
  })
);
const Config = Layer.effect(
  SlackConfig,
  Effect.map(SlackFake, (fake) => ({
    apiUrl: fake.apiUrl,
    appId: Option.none(),
    appListed: true,
    appToken: Option.none(),
    botToken: Option.none(),
    signingSecret: Option.none(),
    socketMode: false,
  }))
);
const Live = SlackCanvasSourceLive.pipe(
  Layer.provideMerge(SlackWireLive),
  Layer.provideMerge(Layer.mergeAll(Config, NoBudget)),
  Layer.provideMerge(
    Layer.mergeAll(
      Layer.scoped(SlackFake, makeSlackFake()),
      FetchHttpClient.layer
    )
  )
);
const fixture = (markdown = "# Plan\n\nBefore", loseNextResponse = false) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const source = yield* SlackCanvasSource;
    const token = yield* fake.grantToken(DEFAULT_WORKSPACE.alice, [
      "canvases:read",
      "canvases:write",
    ]);
    const id = yield* fake.surfaces.addCanvas({
      title: "Plan",
      html: "<p>Before</p>",
      markdown,
      user: DEFAULT_WORKSPACE.alice,
      loseNextResponse,
    });
    return {
      fake,
      source,
      id,
      caller: { token: Redacted.make(token), teamId: DEFAULT_WORKSPACE.team },
      base: { title: "Plan", markdown },
    };
  });

it.live(Live)("Slack canvas source", (it) => {
  it.effect(
    "reads, targets one section, writes and verifies the resulting Markdown",
    () =>
      Effect.gen(function* () {
        const { fake, source, id, caller, base } = yield* fixture();
        expect(yield* source.read(caller, id)).toEqual(base);
        const local = { title: "Renamed", markdown: "# Plan\n\nAfter 🦦" };
        const plan = yield* source.plan(caller, id, { base, local });
        expect(plan._tag).toBe("Ready");
        if (plan._tag !== "Ready") {
          return yield* Effect.die("expected ready plan");
        }
        expect(plan.steps).toEqual([
          {
            _tag: "ReplaceSection",
            sectionId: "section:1",
            markdown: "After 🦦",
          },
          { _tag: "Rename", title: "Renamed" },
        ]);
        yield* Effect.forEach(plan.steps, (step) =>
          source.applyStep(caller, id, step)
        );
        expect(yield* source.verify(caller, id, local)).toEqual({
          matches: true,
          snapshot: local,
        });
        expect(
          (yield* fake.emitted()).filter(
            (entry) => entry.event.type === "file_change"
          )
        ).toHaveLength(2);
      })
  );
  it.effect(
    "detects divergence and already-applied edits without another mutation",
    () =>
      Effect.gen(function* () {
        const { source, id, caller, base } = yield* fixture();
        const local = { ...base, markdown: "# Plan\n\nLocal" };
        yield* source.applyStep(caller, id, {
          _tag: "ReplaceSection",
          sectionId: "section:1",
          markdown: "Remote",
        });
        expect((yield* source.plan(caller, id, { base, local }))._tag).toBe(
          "Conflict"
        );
        const remote = yield* source.read(caller, id);
        expect(
          (yield* source.plan(caller, id, { base, local: remote }))._tag
        ).toBe("Unchanged");
      })
  );
  it.effect("refuses duplicate sections and unsupported embedded content", () =>
    Effect.gen(function* () {
      const { source, id, caller, base } = yield* fixture("Same\n\nSame");
      expect(
        (yield* source.plan(caller, id, {
          base,
          local: { ...base, markdown: "Changed\n\nSame" },
        }))._tag
      ).toBe("Unsupported");
      const embedded = yield* fixture("<div>embed</div>");
      expect(
        (yield* embedded.source.plan(embedded.caller, embedded.id, {
          base: embedded.base,
          local: { ...embedded.base, markdown: "text" },
        }))._tag
      ).toBe("Unsupported");
    })
  );
  it.effect("does not retry an applied mutation whose response was lost", () =>
    Effect.gen(function* () {
      const { fake, source, id, caller } = yield* fixture("Before", true);
      const result = yield* source
        .applyStep(caller, id, { _tag: "Append", markdown: "Once" })
        .pipe(Effect.flip);
      expect(result._tag).toBe("OutcomeUnknown");
      expect((yield* source.read(caller, id)).markdown).toBe("Before\n\nOnce");
      expect(
        (yield* fake.requests()).filter(
          (request) =>
            request.method === "canvases.edit" &&
            request.params.canvas_id === id
        )
      ).toHaveLength(1);
    })
  );
  it.effect("rejects missing write scope and inaccessible canvases", () =>
    Effect.gen(function* () {
      const { fake, source, id } = yield* fixture();
      const readToken = yield* fake.grantToken(DEFAULT_WORKSPACE.alice, [
        "canvases:read",
      ]);
      const readCaller = {
        token: Redacted.make(readToken),
        teamId: DEFAULT_WORKSPACE.team,
      };
      const denied = yield* source
        .applyStep(readCaller, id, { _tag: "Rename", title: "Denied" })
        .pipe(Effect.flip);
      expect(denied._tag === "SlackApiError" && denied.error).toBe(
        "missing_scope"
      );
      const otherToken = yield* fake.grantToken(DEFAULT_WORKSPACE.bob, [
        "canvases:read",
      ]);
      const hidden = yield* source
        .read({ ...readCaller, token: Redacted.make(otherToken) }, id)
        .pipe(Effect.flip);
      expect(hidden._tag === "SlackApiError" && hidden.error).toBe(
        "canvas_not_found"
      );
    })
  );
  it.effect(
    "preserves Unicode and punctuation across generated section edits",
    () =>
      Effect.gen(function* () {
        const samples = [
          "café",
          "東京",
          "👩🏽‍💻",
          "مرحبا",
          "a & b",
          "[link](https://example.com)",
          "**bold**",
          "line\nbreak",
        ];
        for (let index = 0; index < 32; index++) {
          const { source, id, caller, base } = yield* fixture(
            `# Case ${index}\n\nOriginal ${index}`
          );
          const local = {
            ...base,
            markdown: `# Case ${index}\n\n${samples[index % samples.length]} — ${index}`,
          };
          const plan = yield* source.plan(caller, id, { base, local });
          if (plan._tag !== "Ready") {
            return yield* Effect.die(`unexpected plan ${plan._tag}`);
          }
          yield* Effect.forEach(plan.steps, (step) =>
            source.applyStep(caller, id, step)
          );
          expect(yield* source.verify(caller, id, local)).toEqual({
            matches: true,
            snapshot: local,
          });
        }
      })
  );
});
