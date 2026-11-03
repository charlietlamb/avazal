import { Schema } from "effect";
import { canvasEditError, storedCanvasMarkdown } from "../canvas-markdown";
import { jsonParam, requiredParam, SlackError, textParam } from "../params";
import { surfacesOf } from "../surfaces";
import {
  type Caller,
  type MethodContext,
  type MethodFamily,
  userMethod,
} from "./method";

const Content = Schema.Struct({
  type: Schema.Literal("markdown"),
  markdown: Schema.String,
});
const Change = Schema.Union(
  Schema.Struct({
    operation: Schema.Literal("rename"),
    title_content: Content,
  }),
  Schema.Struct({
    operation: Schema.Literal("replace", "insert_at_end"),
    document_content: Content,
  })
);
const decodeChanges = Schema.decodeUnknownOption(Schema.Array(Change));

const canvasOf = (
  { state, params }: MethodContext,
  caller: Caller,
  scope: string
) => {
  if (!state.workspace.tokens.get(caller.token)?.scopes.includes(scope)) {
    throw new SlackError("missing_scope");
  }
  const id = requiredParam(params, "canvas_id");
  const canvas = surfacesOf(state.workspace).canvases.get(id);
  const file = state.workspace.files.get(id);
  if (!(canvas && file) || file.user !== caller.userId) {
    throw new SlackError("canvas_not_found");
  }
  return { canvas, file };
};

export const canvasMethods: MethodFamily = {
  "canvases.getContent": userMethod((context, caller) => {
    const { canvas, file } = canvasOf(context, caller, "canvases:read");
    if (textParam(context.params, "content_type") === "html") {
      return { content: new TextDecoder().decode(file.bytes) };
    }
    const stale = canvas.staleTitle;
    if (stale !== undefined) {
      stale.reads--;
      canvas.staleTitle = stale.reads > 0 ? stale : undefined;
    }
    const heading = stale?.title ?? file.title;
    return {
      content: canvas.exportMarkdown ?? `# ${heading}\n\n${canvas.markdown}`,
    };
  }),
  "canvases.edit": userMethod((context, caller) => {
    const { canvas, file } = canvasOf(context, caller, "canvases:write");
    if (canvas.readOnly) {
      throw new SlackError("no_permission");
    }
    const decoded = decodeChanges(jsonParam(context.params, "changes"));
    if (decoded._tag === "None" || decoded.value.length !== 1) {
      throw new SlackError("invalid_arguments");
    }
    const change = decoded.value[0];
    if (!change) {
      throw new SlackError("invalid_arguments");
    }
    const markdown =
      change.operation === "rename"
        ? change.title_content.markdown
        : storedCanvasMarkdown(
            change.document_content.markdown,
            context.state.workspace.team.domain
          );
    const refusal =
      change.operation === "rename"
        ? undefined
        : canvasEditError(change.document_content.markdown);
    if (refusal !== undefined) {
      throw new SlackError(refusal);
    }
    if (change.operation === "rename") {
      canvas.staleTitle =
        canvas.renameLagReads > 0
          ? { title: file.title, reads: canvas.renameLagReads }
          : undefined;
      file.title = markdown;
    } else if (change.operation === "insert_at_end") {
      canvas.markdown += `\n\n${markdown}`;
    } else {
      canvas.markdown = markdown;
    }
    canvas.updated = Math.floor(context.now / 1000);
    canvas.lastEditor = caller.userId;
    context.emit({
      event: {
        type: "file_change",
        file_id: canvas.id,
        event_ts: String(context.now / 1000),
      },
      userIds: [caller.userId],
    });
    if (canvas.loseNextResponse) {
      canvas.loseNextResponse = false;
      throw new SlackError("fatal_error");
    }
    return {};
  }),
};
