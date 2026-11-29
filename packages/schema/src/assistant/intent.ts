import { Either, ParseResult, Schema } from "effect";
import { AskAction } from "../agents/runs/events";
import { MessageRef } from "../ambient/classification";
import { ConversationId, ExternalId } from "../chat/ids";

const ASK_BLOCK_ID = /^ask:chcv_([^:]+):([^:]+)$/;

export const AskBlockRef = Schema.transformOrFail(
  Schema.String.pipe(Schema.maxLength(255)),
  Schema.Struct({ conversationId: ConversationId, messageId: ExternalId }),
  {
    strict: true,
    decode: (blockId, _, ast) => {
      const match = ASK_BLOCK_ID.exec(blockId);
      return match?.[1] && match[2]
        ? ParseResult.succeed({
            conversationId: `chcv_${match[1]}` as const,
            messageId: match[2],
          })
        : ParseResult.fail(new ParseResult.Type(ast, blockId));
    },
    encode: ({ conversationId, messageId }) =>
      Either.right(`ask:${conversationId}:${messageId}`),
  }
);
export type AskBlockRef = typeof AskBlockRef.Type;

export const AskRefRejected = Schema.TaggedStruct("AskRefRejected", {
  reason: Schema.Literal("partial_ref", "bad_block_id"),
});
export type AskRefRejected = typeof AskRefRejected.Type;

export const withAskRef = (
  action: AskAction,
  blockId: string
): Either.Either<AskAction, AskRefRejected> => {
  const has = ["conversationId", "messageId"].filter(
    (key) => key in action.input
  ).length;
  if (has === 2) {
    return Either.right(action);
  }
  if (has === 1) {
    return Either.left(AskRefRejected.make({ reason: "partial_ref" }));
  }
  return Either.mapBoth(Schema.decodeEither(AskBlockRef)(blockId), {
    onLeft: () => AskRefRejected.make({ reason: "bad_block_id" }),
    onRight: (ref) => ({ ...action, input: { ...action.input, ...ref } }),
  });
};

export const ModalKind = Schema.Literal(
  "shortcut",
  "edit_draft",
  "pick_agent",
  "settings"
);
export type ModalKind = typeof ModalKind.Type;

export const AssistantIntent = Schema.Union(
  Schema.TaggedStruct("Call", { action: AskAction }),
  Schema.TaggedStruct("OpenModal", {
    kind: ModalKind,
    ref: Schema.optional(MessageRef),
    draftId: Schema.optional(Schema.String),
  })
);
export type AssistantIntent = typeof AssistantIntent.Type;
