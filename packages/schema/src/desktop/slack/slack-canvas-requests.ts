import { Schema } from "effect";
import { CanvasComments } from "../../documents/canvas-comments";
import { SlackFailure } from "./slack-failure";
import { WorkspaceTarget } from "./slack-target";

export class ReadCanvasComments extends Schema.TaggedRequest<ReadCanvasComments>()(
  "ReadCanvasComments",
  {
    failure: SlackFailure,
    success: CanvasComments,
    payload: { ...WorkspaceTarget, fileId: Schema.String },
  }
) {}
