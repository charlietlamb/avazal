import { expect } from "bun:test";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { UNRECOGNIZED_EXPORT } from "@avazal/slack/canvas/canvas-source";
import { SlackWire } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { Effect, Redacted, Schema } from "effect";
import { CanvasTestLive, canvasFixture } from "./canvas-harness";

it.live(CanvasTestLive)("Slack canvas source", (it) => {
  it.effect(
    "recognizes an already applied normalized write without resending",
    () =>
      Effect.gen(function* () {
        const { source, id, caller, fake } = yield* canvasFixture(
          "Before\n\n---\n\n* [x] done"
        );
        const plan = yield* source.plan(caller, id, {
          base: { title: "Plan", markdown: "Before" },
          local: {
            title: "Plan",
            markdown: "Before\n\n***\n\n\n\n* [x] done\n",
          },
          bodyWrite: "replace-document",
        });
        expect(plan._tag).toBe("Unchanged");
        expect(
          (yield* fake.requests()).filter(
            (request) => request.method === "canvases.edit"
          )
        ).toHaveLength(0);
      })
  );

  it.effect(
    "keeps the exported title separate while preserving a matching body heading",
    () =>
      Effect.gen(function* () {
        const { source, id, caller } = yield* canvasFixture("Before");
        const wire = yield* SlackWire;
        expect((yield* source.read(caller, id)).markdown).toBe("Before");
        const body = "# Plan\n\nA deliberate body heading";
        yield* source.applyStep(caller, id, {
          _tag: "ReplaceDocument",
          markdown: body,
        });
        const raw = yield* wire.call(
          "canvases.getContent",
          { canvas_id: id, content_type: "markdown" },
          Schema.Struct({ content: Schema.String }),
          caller
        );
        expect(raw.content).toBe(`# Plan\n\n${body}`);
        expect((yield* source.read(caller, id)).markdown).toBe(body);
        expect(
          (yield* source.verify(caller, id, { title: "Plan", markdown: body }))
            .matches
        ).toBe(true);
      })
  );

  it.effect(
    "refuses title-only and unrecognized exports before planning a body write",
    () =>
      Effect.gen(function* () {
        for (const exported of [
          "# Plan",
          "# Plan\n",
          "## Plan\n\nBody",
          "# Other title\n\nBody",
          "Body without an envelope",
        ]) {
          const { source, id, caller, base, fake } = yield* canvasFixture(
            "Body",
            false,
            exported
          );
          const result = yield* source
            .plan(caller, id, {
              base,
              local: { ...base, markdown: "Changed" },
              bodyWrite: "replace-document",
            })
            .pipe(Effect.flip);
          expect(result).toMatchObject({
            _tag: "SlackApiError",
            error: UNRECOGNIZED_EXPORT,
          });
          expect(
            (yield* fake.requests()).filter(
              (request) =>
                request.method === "canvases.edit" &&
                request.params.canvas_id === id
            )
          ).toHaveLength(0);
        }
      })
  );

  it.effect(
    "verifies Slack dropping one terminal prose LF without relaxing preflight",
    () =>
      Effect.gen(function* () {
        const body =
          "* hello world\n* Avazal inbound QA\n\nRich editor QA 0052";
        const { source, id, caller } = yield* canvasFixture(body);
        const expected = { title: "Plan", markdown: `${body}\n` };
        const result = yield* source.verify(caller, id, expected);
        expect(result.matches).toBe(true);
        expect(result.snapshot.markdown).toBe(body);
        expect(
          (yield* source.plan(caller, id, {
            base: expected,
            local: { ...expected, markdown: "Another edit" },
            bodyWrite: "replace-document",
          }))._tag
        ).toBe("Conflict");
      })
  );

  it.effect(
    "requires explicit document replacement, writes and verifies Markdown",
    () =>
      Effect.gen(function* () {
        const { fake, source, id, caller, base } = yield* canvasFixture();
        expect(yield* source.read(caller, id)).toEqual(base);
        const local = { title: "Renamed", markdown: "# Plan\n\nAfter 🦦" };
        const plan = yield* source.plan(caller, id, {
          base,
          local,
          bodyWrite: "replace-document",
        });
        expect(plan._tag).toBe("Ready");
        if (plan._tag !== "Ready") {
          return yield* Effect.die("expected ready plan");
        }
        expect(plan.steps).toEqual([
          {
            _tag: "ReplaceDocument",
            markdown: "# Plan\n\nAfter 🦦",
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
            (entry) =>
              entry.event.type === "file_change" && entry.event.file_id === id
          )
        ).toHaveLength(2);
      })
  );
  it.effect(
    "detects divergence and already-applied edits without another mutation",
    () =>
      Effect.gen(function* () {
        const { source, id, caller, base } = yield* canvasFixture();
        const local = { ...base, markdown: "# Plan\n\nLocal" };
        yield* source.applyStep(caller, id, {
          _tag: "ReplaceDocument",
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
      const { source, id, caller, base } = yield* canvasFixture("Same\n\nSame");
      expect(
        (yield* source.plan(caller, id, {
          base,
          local: { ...base, markdown: "Changed\n\nSame" },
        }))._tag
      ).toBe("Unsupported");
      expect(
        (yield* source.plan(caller, id, {
          base,
          bodyWrite: "replace-document",
          local: { ...base, markdown: "See [notes](#notes)" },
        }))._tag
      ).toBe("Unsupported");
      const embedded = yield* canvasFixture("<div>embed</div>");
      expect(
        (yield* embedded.source.plan(embedded.caller, embedded.id, {
          base: embedded.base,
          bodyWrite: "replace-document",
          local: { ...embedded.base, markdown: "text" },
        }))._tag
      ).toBe("Unsupported");
    })
  );
  it.effect("replaces a document whose previous body has a code block", () =>
    Effect.gen(function* () {
      const { source, id, caller, base } = yield* canvasFixture(
        "- [ ] check the mirror\n\n```\nconst ok = true;\n```"
      );
      expect(
        (yield* source.plan(caller, id, {
          base,
          bodyWrite: "replace-document",
          local: { ...base, markdown: "## Goal\n\n> Ship it" },
        }))._tag
      ).toBe("Ready");
    })
  );
  it.effect("checks access without downloading the canvas", () =>
    Effect.gen(function* () {
      const { fake, source, id, caller } = yield* canvasFixture("Body");
      const before = (yield* fake.requests()).length;
      yield* source.access(caller, id);
      const methods = (yield* fake.requests())
        .slice(before)
        .map((request) => request.method);
      expect(methods).toEqual(["files.info"]);
    })
  );
  it.effect("does not retry an applied mutation whose response was lost", () =>
    Effect.gen(function* () {
      const { fake, source, id, caller } = yield* canvasFixture("Before", true);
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
      const { fake, source, id } = yield* canvasFixture();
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
    "preserves Unicode and punctuation across explicit document replacements",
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
          const { source, id, caller, base } = yield* canvasFixture(
            `# Case ${index}\n\nOriginal ${index}`
          );
          const local = {
            ...base,
            markdown: `# Case ${index}\n\n${samples[index % samples.length]} — ${index}`,
          };
          const plan = yield* source.plan(caller, id, {
            base,
            local,
            bodyWrite: "replace-document",
          });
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
