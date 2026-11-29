import { Schema } from "effect";
import {
  applyFakeBlockChange,
  type BlockChange,
  fakeCanvasHtml,
  fakeCanvasSections,
} from "../canvas/canvas-blocks";
import {
  canvasEditError,
  storedCanvasMarkdown,
} from "../canvas/canvas-markdown";
import {
  jsonParam,
  requiredParam,
  SlackError,
  textParam,
} from "../http/params";
import { createCanvas } from "../workspace/surfaces";
import { joinedConversation } from "../workspace/workspace-state";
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
    operation: Schema.Literal("replace", "insert_after", "insert_before"),
    section_id: Schema.String,
    document_content: Content,
  }),
  Schema.Struct({
    operation: Schema.Literal("delete"),
    section_id: Schema.String,
  }),
  Schema.Struct({
    operation: Schema.Literal("rename"),
    title_content: Content,
  }),
  Schema.Struct({
    operation: Schema.Literal("replace", "insert_at_end", "insert_at_start"),
    document_content: Content,
  })
);
type Change = typeof Change.Type;

const blockChange = (
  change: Change,
  markdown: string
): BlockChange | undefined => {
  if (change.operation === "delete") {
    return change;
  }
  if (change.operation === "insert_at_start") {
    return { operation: "insert_at_start", markdown };
  }
  const sectionId = "section_id" in change ? change.section_id : undefined;
  if (
    change.operation === "rename" ||
    change.operation === "insert_at_end" ||
    sectionId === undefined
  ) {
    return;
  }
  return { operation: change.operation, section_id: sectionId, markdown };
};
const decodeChanges = Schema.decodeUnknownOption(Schema.Array(Change));
const decodeCriteria = Schema.decodeUnknownOption(
  Schema.Struct({ contains_text: Schema.String })
);

const requireScope = (
  { state }: MethodContext,
  caller: Caller,
  scope: string
) => {
  if (!state.workspace.tokens.get(caller.token)?.scopes.includes(scope)) {
    throw new SlackError({ code: "missing_scope" });
  }
};

const canvasOf = (context: MethodContext, caller: Caller, scope: string) => {
  requireScope(context, caller, scope);
  const { state, params } = context;
  const id = requiredParam(params, "canvas_id");
  const canvas = state.workspace.surfaces.canvases.get(id);
  const file = state.workspace.files.get(id);
  if (!(canvas && file) || file.user !== caller.userId) {
    throw new SlackError({ code: "canvas_not_found" });
  }
  return { canvas, file };
};

const contentOf = (change: Change) => {
  if (change.operation === "rename") {
    return change.title_content.markdown;
  }
  return change.operation === "delete" ? "" : change.document_content.markdown;
};

type Target = ReturnType<typeof canvasOf>;

const applyChange = (
  canvas: Target["canvas"],
  file: Target["file"],
  change: Change,
  domain: string
) => {
  const source = contentOf(change);
  if (change.operation === "rename") {
    canvas.staleTitle =
      canvas.renameLagReads > 0
        ? { title: file.title, reads: canvas.renameLagReads }
        : undefined;
    file.title = source;
    return;
  }
  const refusal =
    change.operation === "delete" ? undefined : canvasEditError(source);
  if (refusal !== undefined) {
    throw new SlackError({ code: refusal });
  }
  const markdown = storedCanvasMarkdown(source, domain);
  const block = blockChange(change, markdown);
  if (block !== undefined) {
    applyFakeBlockChange(canvas, block);
  } else if (change.operation === "insert_at_end") {
    canvas.markdown += `\n\n${markdown}`;
  } else {
    canvas.markdown = markdown;
  }
};

export const canvasMethods: MethodFamily = {
  "canvases.create": userMethod((context, caller) => {
    requireScope(context, caller, "canvases:write");
    const { state, params, now } = context;
    const channel = textParam(params, "channel_id");
    if (channel !== undefined) {
      joinedConversation(state.workspace, channel, caller.userId);
    }
    const title = textParam(params, "title") ?? "Untitled";
    const canvasId = createCanvas(state.workspace, now, {
      title,
      html: "",
      user: caller.userId,
    });
    if (channel !== undefined) {
      state.workspace.conversations
        .get(channel)
        ?.tabs.push({ type: "canvas", fileId: canvasId, label: title });
    }
    return { canvas_id: canvasId };
  }),
  "canvases.getContent": userMethod((context, caller) => {
    const { canvas, file } = canvasOf(context, caller, "canvases:read");
    if (textParam(context.params, "content_type") === "html") {
      return { content: fakeCanvasHtml(canvas, file.title) };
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
  "canvases.sections.lookup": userMethod((context, caller) => {
    requireScope(context, caller, "canvases:read");
    const canvas = context.state.workspace.surfaces.canvases.get(
      requiredParam(context.params, "canvas_id")
    );
    if (canvas === undefined) {
      throw new SlackError({ code: "canvas_not_found" });
    }
    const criteria = decodeCriteria(jsonParam(context.params, "criteria"));
    if (criteria._tag === "None") {
      throw new SlackError({ code: "invalid_arguments" });
    }
    const wanted = criteria.value.contains_text;
    return {
      sections: fakeCanvasSections(canvas)
        .filter(({ text }) => text.includes(wanted))
        .map(({ id }) => ({ id })),
    };
  }),
  "canvases.edit": userMethod((context, caller) => {
    const { canvas, file } = canvasOf(context, caller, "canvases:write");
    if (canvas.readOnly) {
      throw new SlackError({ code: "no_permission" });
    }
    const decoded = decodeChanges(jsonParam(context.params, "changes"));
    if (decoded._tag === "None" || decoded.value.length !== 1) {
      throw new SlackError({ code: "invalid_arguments" });
    }
    const change = decoded.value[0];
    if (!change) {
      throw new SlackError({ code: "invalid_arguments" });
    }
    applyChange(canvas, file, change, context.state.workspace.team.domain);
    canvas.updated = Math.floor(context.now / 1000);
    canvas.lastEditor = caller.userId;
    context.emit({
      event: {
        type: "file_change",
        file_id: canvas.id,
        user_id: caller.userId,
        event_ts: String(context.now / 1000),
      },
      userIds: [caller.userId],
    });
    if (canvas.loseNextResponse) {
      canvas.loseNextResponse = false;
      throw new SlackError({ code: "fatal_error" });
    }
    return {};
  }),
};
