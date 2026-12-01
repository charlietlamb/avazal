import { Either, ParseResult, Schema } from "effect";
import { AskAction } from "../agents/runs/events";
import { MessageRef } from "../ambient/classification";
import { ConversationId, SlackMessageId } from "../chat/ids";
import { messageId } from "../public/ids";

const ASK_BLOCK_ID = /^ask:chcv_([^:@/]+):([^:@/]+)$/;

export const AskBlockRef = Schema.transformOrFail(
  Schema.String.pipe(Schema.maxLength(255)),
  Schema.Struct({ conversationId: ConversationId, messageId: SlackMessageId }),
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
  reason: Schema.Literal("bad_block_id"),
});
export type AskRefRejected = typeof AskRefRejected.Type;

const ASK_FIELD: Readonly<Record<string, string>> = { runs_create: "ask" };

export const withAskRef = (
  action: AskAction,
  blockId: string
): Either.Either<AskAction, AskRefRejected> => {
  const field = ASK_FIELD[action.tool] ?? "id";
  if (field in action.input) {
    return Either.right(action);
  }
  return Either.mapBoth(Schema.decodeEither(AskBlockRef)(blockId), {
    onLeft: () => AskRefRejected.make({ reason: "bad_block_id" }),
    onRight: ({ conversationId, messageId: message }) => ({
      ...action,
      input: { ...action.input, [field]: messageId(conversationId, message) },
    }),
  });
};

export const ModalKind = Schema.Literal("shortcut", "edit_draft", "pick_agent");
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
