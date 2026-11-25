import { Context, Effect, Layer, Schedule, Schema } from "effect";
import { SlackConfig } from "../config";
import { Empty } from "../schemas/responses";
import { SurfaceFileInfo } from "../schemas/surfaces";
import {
  type Caller,
  SlackApiError,
  SlackWire,
  type WireError,
} from "../transport/wire";
import { canvasBlockPlan } from "./canvas-block-plan";
import {
  type CanvasPlan,
  type CanvasSnapshot,
  type CanvasStep,
  type CanvasWriteRequest,
  canvasBodyStep,
  canvasExport,
  sameCanvas,
  verifiesCanvas,
} from "./canvas-contract";
import { canvasWriteIssue } from "./canvas-profile";

const Content = Schema.Struct({ content: Schema.String });
const FileSeen = Schema.Struct({ file: Schema.Struct({ id: Schema.String }) });
export const UNRECOGNIZED_EXPORT = "unrecognized_export";
interface Fetched {
  readonly heading: string | undefined;
  readonly markdown: string | undefined;
  readonly title: string;
}

const headingSettles = Schedule.recurWhile<Fetched>(
  ({ heading, title }) => heading !== undefined && heading !== title
).pipe(
  Schedule.intersect(Schedule.spaced("500 millis")),
  Schedule.intersect(Schedule.recurs(6)),
  Schedule.passthrough
);

type Call<A> = Effect.Effect<A, WireError>;

const markdownContent = (markdown: string) => ({ type: "markdown", markdown });

const canvasChange = (step: CanvasStep) => {
  switch (step._tag) {
    case "Rename":
      return {
        operation: "rename",
        title_content: markdownContent(step.title),
      };
    case "ReplaceDocument":
      return {
        operation: "replace",
        document_content: markdownContent(step.markdown),
      };
    case "Append":
      return {
        operation: "insert_at_end",
        document_content: markdownContent(step.markdown),
      };
    case "ReplaceBlock":
      return {
        operation: "replace",
        section_id: step.id,
        document_content: markdownContent(step.markdown),
      };
    case "InsertAfter":
      return {
        operation: "insert_after",
        section_id: step.id,
        document_content: markdownContent(step.markdown),
      };
    case "InsertBefore":
      return {
        operation: "insert_before",
        section_id: step.id,
        document_content: markdownContent(step.markdown),
      };
    case "InsertAtStart":
      return {
        operation: "insert_at_start",
        document_content: markdownContent(step.markdown),
      };
    case "DeleteBlock":
      return { operation: "delete", section_id: step.id };
    default:
      return step satisfies never;
  }
};
interface CanvasSource {
  readonly access: (caller: Caller, id: string) => Call<void>;
  readonly applyStep: (
    caller: Caller,
    id: string,
    step: CanvasStep
  ) => Call<void>;
  readonly plan: (
    caller: Caller,
    id: string,
    input: CanvasWriteRequest
  ) => Call<CanvasPlan>;
  readonly read: (caller: Caller, id: string) => Call<CanvasSnapshot>;
  readonly verify: (
    caller: Caller,
    id: string,
    expected: CanvasSnapshot
  ) => Call<{ readonly matches: boolean; readonly snapshot: CanvasSnapshot }>;
}

const wholePlan = (
  input: CanvasWriteRequest,
  remote: CanvasSnapshot,
  options: { readonly richWrites: boolean }
): CanvasPlan => {
  const { base, local } = input;
  if (!sameCanvas(remote, base)) {
    return { _tag: "Conflict", remote };
  }
  const steps: CanvasStep[] = [];
  if (local.markdown !== base.markdown) {
    const body = canvasBodyStep(input, options);
    if (body._tag === "Refused") {
      return { _tag: "Unsupported", reason: body.reason };
    }
    steps.push(body.step);
  }
  if (local.title !== base.title) {
    steps.push({ _tag: "Rename", title: local.title });
  }
  return { _tag: "Ready", remote, steps };
};

export class SlackCanvasSource extends Context.Tag(
  "@avazal/slack/CanvasSource"
)<SlackCanvasSource, CanvasSource>() {}

export const SlackCanvasSourceLive = Layer.effect(
  SlackCanvasSource,
  Effect.gen(function* () {
    const wire = yield* SlackWire;
    const { canvasRichWrites } = yield* SlackConfig;
    const fetchCanvas = (caller: Caller, id: string): Call<Fetched> =>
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
        const exported = canvasExport(content);
        const title = file.title ?? file.name ?? "Untitled";
        return {
          title,
          heading: exported?.heading,
          markdown: exported?.markdown,
        };
      });

    const read: CanvasSource["read"] = (caller, id) =>
      fetchCanvas(caller, id).pipe(
        Effect.repeat(headingSettles),
        Effect.flatMap(({ heading, title, markdown }) =>
          heading === title && markdown !== undefined
            ? Effect.succeed({ title, markdown })
            : Effect.logWarning("Slack canvas export unrecognized").pipe(
                Effect.annotateLogs({
                  reason:
                    heading === undefined ? "no_envelope" : "heading_differs",
                  titleLength: title.length,
                  headingLength: heading?.length,
                }),
                Effect.zipRight(
                  new SlackApiError({
                    method: "canvases.getContent",
                    error: UNRECOGNIZED_EXPORT,
                  })
                )
              )
        ),
        Effect.withSpan("SlackCanvasSource.read"),
        Effect.annotateLogs({ canvasId: id })
      );

    const access: CanvasSource["access"] = (caller, id) =>
      wire
        .call("files.info", { file: id }, FileSeen, caller)
        .pipe(
          Effect.asVoid,
          Effect.withSpan("SlackCanvasSource.access"),
          Effect.annotateLogs({ canvasId: id })
        );

    const blocks = (
      caller: Caller,
      id: string,
      input: CanvasWriteRequest,
      remote: CanvasSnapshot
    ) =>
      Effect.gen(function* () {
        const { content } = yield* wire.call(
          "canvases.getContent",
          { canvas_id: id, content_type: "html" },
          Content,
          caller
        );
        const planned = canvasBlockPlan({
          base: input.base.markdown,
          local: input.local.markdown,
          remote: remote.markdown,
          html: content,
        });
        if (planned._tag === "Unmapped") {
          return;
        }
        const issue = planned.steps
          .flatMap((step) => ("markdown" in step ? [step.markdown] : []))
          .map((markdown) =>
            canvasWriteIssue(markdown, { richWrites: canvasRichWrites })
          )
          .find((found) => found !== undefined);
        if (issue !== undefined) {
          return {
            _tag: "Unsupported",
            reason: `${issue}. Your draft is preserved.`,
          } as const;
        }
        return planned.steps.length === 0
          ? ({ _tag: "Unchanged", remote } as const)
          : ({
              _tag: "Ready",
              remote,
              steps: planned.steps,
              expected: { title: remote.title, markdown: planned.expected },
              alternative: {
                title: remote.title,
                markdown: planned.alternative,
              },
              overwritten: planned.overwritten,
            } as const);
      });

    const plan: CanvasSource["plan"] = (caller, id, input) =>
      Effect.gen(function* () {
        const { base, local } = input;
        const remote = yield* read(caller, id);
        if (verifiesCanvas(remote, local) || sameCanvas(base, local)) {
          return { _tag: "Unchanged", remote } as const;
        }
        const byBlock =
          input.bodyWrite === "replace-document" && local.title === base.title
            ? yield* blocks(caller, id, input, remote)
            : undefined;
        if (byBlock !== undefined) {
          return byBlock;
        }
        return wholePlan(input, remote, { richWrites: canvasRichWrites });
      }).pipe(
        Effect.withSpan("SlackCanvasSource.plan"),
        Effect.annotateLogs({ canvasId: id })
      );

    const applyStep: CanvasSource["applyStep"] = (caller, id, step) => {
      const change = canvasChange(step);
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
          matches: verifiesCanvas(snapshot, expected),
          snapshot,
        })),
        Effect.withSpan("SlackCanvasSource.verify")
      );
    return SlackCanvasSource.of({ access, read, plan, applyStep, verify });
  })
);
