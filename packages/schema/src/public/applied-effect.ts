import { Schema } from "effect";
import { UndoToken } from "../agents/runs/events";
import { ObjectRef } from "../refs/object-ref";

export const AppliedEffect = Schema.Struct({
  target: ObjectRef.annotations({
    description:
      "What the effect created or changed: the task, the message or the link target.",
  }),
  undo: UndoToken,
}).annotations({ identifier: "AppliedEffect" });
export type AppliedEffect = typeof AppliedEffect.Type;
