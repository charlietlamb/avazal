import { Context, Effect, Layer, Schedule, Schema } from "effect";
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
import { SlackConfig } from "./config";
import { Empty } from "./schemas/responses";
import { SurfaceFileInfo } from "./schemas/surfaces";
import { type Caller, SlackApiError, SlackWire, type WireError } from "./wire";

const Content = Schema.Struct({ content: Schema.String });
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
            : new SlackApiError({
                method: "canvases.getContent",
                error: "undecodable_response",
              })
        ),
        Effect.withSpan("SlackCanvasSource.read"),
        Effect.annotateLogs({ canvasId: id })
      );

    const access: CanvasSource["access"] = (caller, id) =>
      wire
        .call("files.info", { file: id }, SurfaceFileInfo, caller)
        .pipe(
          Effect.asVoid,
          Effect.withSpan("SlackCanvasSource.access"),
          Effect.annotateLogs({ canvasId: id })
        );

    const plan: CanvasSource["plan"] = (caller, id, input) =>
      Effect.gen(function* () {
        const { base, local } = input;
        const remote = yield* read(caller, id);
        if (verifiesCanvas(remote, local) || sameCanvas(base, local)) {
          return { _tag: "Unchanged", remote } as const;
        }
        if (!sameCanvas(remote, base)) {
          return { _tag: "Conflict", remote } as const;
        }
        const steps: CanvasStep[] = [];
        if (local.markdown !== base.markdown) {
          const body = canvasBodyStep(input, {
            richWrites: canvasRichWrites,
          });
          if (body._tag === "Refused") {
            return { _tag: "Unsupported", reason: body.reason } as const;
          }
          steps.push(body.step);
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
          matches: verifiesCanvas(snapshot, expected),
          snapshot,
        })),
        Effect.withSpan("SlackCanvasSource.verify")
      );
    return SlackCanvasSource.of({ access, read, plan, applyStep, verify });
  })
);
