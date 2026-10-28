import { Context, Effect, Layer, Schema } from "effect";
import {
  type CanvasPlan,
  type CanvasSnapshot,
  type CanvasStep,
  changedCanvasBlocks,
  sameCanvas,
} from "./canvas-contract";
import { Empty } from "./schemas/responses";
import { SurfaceFileInfo } from "./schemas/surfaces";
import { type Caller, SlackWire, type WireError } from "./wire";

const Content = Schema.Struct({ content: Schema.String });
const Sections = Schema.Struct({
  sections: Schema.Array(Schema.Struct({ id: Schema.String })),
});

type Call<A> = Effect.Effect<A, WireError>;
interface CanvasSource {
  readonly applyStep: (
    caller: Caller,
    id: string,
    step: CanvasStep
  ) => Call<void>;
  readonly plan: (
    caller: Caller,
    id: string,
    input: { readonly base: CanvasSnapshot; readonly local: CanvasSnapshot }
  ) => Call<CanvasPlan>;
  readonly read: (caller: Caller, id: string) => Call<CanvasSnapshot>;
  readonly verify: (
    caller: Caller,
    id: string,
    expected: CanvasSnapshot
  ) => Call<{ readonly matches: boolean; readonly snapshot: CanvasSnapshot }>;
}

export class SlackCanvasSource extends Context.Tag(
  "@avazal/slack/CanvasSource"
)<SlackCanvasSource, CanvasSource>() {}

export const SlackCanvasSourceLive = Layer.effect(
  SlackCanvasSource,
  Effect.gen(function* () {
    const wire = yield* SlackWire;
    const read: CanvasSource["read"] = (caller, id) =>
      Effect.gen(function* () {
        const { file } = yield* wire.call(
          "files.info",
          { file: id },
          SurfaceFileInfo,
          caller
        );
        const { content } = yield* wire.call(
          "canvases.getContent",
          {
            canvas_id: id,
            content_type: "markdown",
          },
          Content,
          caller
        );
        return {
          title: file.title ?? file.name ?? "Untitled",
          markdown: content,
        };
      }).pipe(
        Effect.withSpan("SlackCanvasSource.read"),
        Effect.annotateLogs({ canvasId: id })
      );

    const bodySteps = (
      caller: Caller,
      id: string,
      base: string,
      local: string
    ) =>
      Effect.gen(function* () {
        if (base === local) {
          return [] satisfies CanvasStep[];
        }
        const changes = changedCanvasBlocks(base, local);
        if (changes === undefined) {
          return;
        }
        const steps: CanvasStep[] = [];
        for (const change of changes) {
          const { sections } = yield* wire.call(
            "canvases.sections.lookup",
            {
              canvas_id: id,
              criteria: JSON.stringify({ contains_text: change.text }),
            },
            Sections,
            caller
          );
          const section = sections.length === 1 ? sections[0] : undefined;
          if (
            section === undefined ||
            steps.some(
              (step) =>
                step._tag === "ReplaceSection" && step.sectionId === section.id
            )
          ) {
            return;
          }
          steps.push({
            _tag: "ReplaceSection",
            sectionId: section.id,
            markdown: change.replacement,
          });
        }
        return steps;
      });

    const plan: CanvasSource["plan"] = (caller, id, { base, local }) =>
      Effect.gen(function* () {
        const remote = yield* read(caller, id);
        if (sameCanvas(remote, local)) {
          return { _tag: "Unchanged", remote } as const;
        }
        if (!sameCanvas(remote, base)) {
          return { _tag: "Conflict", remote } as const;
        }
        const steps = yield* bodySteps(
          caller,
          id,
          base.markdown,
          local.markdown
        );
        if (steps === undefined) {
          return {
            _tag: "Unsupported",
            reason:
              "This change cannot be mapped to unique Slack sections. Edit it in Slack; your draft is preserved.",
          } as const;
        }
        if (local.title !== base.title) {
          steps.push({ _tag: "Rename", title: local.title });
        }
        return { _tag: "Ready", remote, steps } as const;
      }).pipe(
        Effect.withSpan("SlackCanvasSource.plan"),
        Effect.annotateLogs({ canvasId: id })
      );

    const applyStep: CanvasSource["applyStep"] = (caller, id, step) => {
      const change =
        step._tag === "Rename"
          ? {
              operation: "rename",
              title_content: { type: "markdown", markdown: step.title },
            }
          : {
              operation: step._tag === "Append" ? "insert_at_end" : "replace",
              ...(step._tag === "ReplaceSection"
                ? { section_id: step.sectionId }
                : {}),
              document_content: { type: "markdown", markdown: step.markdown },
            };
      return wire
        .call(
          "canvases.edit",
          { canvas_id: id, changes: JSON.stringify([change]) },
          Empty,
          caller
        )
        .pipe(
          Effect.asVoid,
          Effect.withSpan("SlackCanvasSource.applyStep"),
          Effect.annotateLogs({ canvasId: id })
        );
    };
    const verify: CanvasSource["verify"] = (caller, id, expected) =>
      read(caller, id).pipe(
        Effect.map((snapshot) => ({
          matches: sameCanvas(snapshot, expected),
          snapshot,
        })),
        Effect.withSpan("SlackCanvasSource.verify")
      );
    return SlackCanvasSource.of({ read, plan, applyStep, verify });
  })
);
